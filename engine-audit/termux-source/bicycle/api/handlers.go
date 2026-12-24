package api

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/gobicycle/bicycle/config"
	"github.com/gobicycle/bicycle/core"
	"github.com/gobicycle/bicycle/metrics"
	"github.com/gofrs/uuid"
	"github.com/shopspring/decimal"
	log "github.com/sirupsen/logrus"
	"github.com/tonkeeper/tongo/boc"
	"github.com/xssnick/tonutils-go/address"
	"github.com/xssnick/tonutils-go/tlb"
	"github.com/xssnick/tonutils-go/ton"
	"github.com/xssnick/tonutils-go/ton/wallet"
	"math/big"
	"net/http"
	"strconv"
	"strings"
	"sync"
)

type Handler struct {
	storage          storage
	blockchain       blockchain
	token            string
	shard            byte
	mutex            sync.Mutex
	hotWalletAddress address.Address
	tonHotWallet     *wallet.Wallet
	tonBasicWallet   *wallet.Wallet
	jettonHotWallets map[string]core.JettonWallet
}

type WithdrawalRequest struct {
	UserID        string     `json:"user_id"`
	QueryID       string     `json:"query_id"`
	Currency      string     `json:"currency"`
	Amount        core.Coins `json:"amount"`
	Destination   string     `json:"destination"`
	Comment       string     `json:"comment"`
	BinaryComment string     `json:"binary_comment"`
}

type ServiceTonWithdrawalRequest struct {
	From string `json:"from"`
}

type ServiceJettonWithdrawalRequest struct {
	Owner        string `json:"owner"`
	JettonMaster string `json:"jetton_master"`
}

type WalletAddress struct {
	Address  string `json:"address"`
	Currency string `json:"currency"`
}

type GetAddressesResponse struct {
	Addresses []WalletAddress `json:"addresses"`
}

type WithdrawalResponse struct {
	ID int64 `json:"ID"`
}

type GetBalanceResponse struct {
	Balance          string `json:"balance"`
	Status           string `json:"status,omitempty"`
	ProcessingAmount string `json:"total_processing_amount,omitempty"`
	PendingAmount    string `json:"total_pending_amount,omitempty"`
}

type ResolveResponse struct {
	Address string `json:"address"`
}

type WithdrawalStatusResponse struct {
	UserID  string                `json:"user_id"`
	QueryID string                `json:"query_id"`
	Status  core.WithdrawalStatus `json:"status"`
	TxHash  string                `json:"tx_hash,omitempty"`
}

type GetIncomeResponse struct {
	Side         string        `json:"counting_side"`
	TotalIncomes []totalIncome `json:"total_income"`
}

type GetHistoryResponse struct {
	Incomes []income `json:"incomes"`
}

type GetIncomeByTxResponse struct {
	Currency string `json:"currency"`
	Income   income `json:"income"`
}

type totalIncome struct {
	Address  string `json:"deposit_address"`
	Amount   string `json:"amount"`
	Currency string `json:"currency"`
}

type income struct {
	DepositAddress string `json:"deposit_address"`
	SourceAddress  string `json:"source_address,omitempty"`
	Amount         string `json:"amount"`
	Comment        string `json:"comment,omitempty"`
	TxHash         string `json:"tx_hash,omitempty"`
}

func NewHandler(s storage, b blockchain, token string, shard byte, hotWalletAddress address.Address, tonHotWallet *wallet.Wallet, tonBasicWallet *wallet.Wallet, jettonHotWallets map[string]core.JettonWallet) *Handler {
	return &Handler{storage: s, blockchain: b, token: token, shard: shard, hotWalletAddress: hotWalletAddress, tonHotWallet: tonHotWallet, tonBasicWallet: tonBasicWallet, jettonHotWallets: jettonHotWallets}
}

func (h *Handler) getNewAddress(resp http.ResponseWriter, req *http.Request) {
	var data struct {
		UserID   string `json:"user_id"`
		Currency string `json:"currency"`
	}
	err := json.NewDecoder(req.Body).Decode(&data)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, fmt.Sprintf("decode payload data err: %v", err))
		return
	}
	if !isValidCurrency(data.Currency) {
		writeHttpError(resp, http.StatusBadRequest, "invalid currency type")
		return
	}
	h.mutex.Lock()
	defer h.mutex.Unlock() // To prevent data race
	data.UserID = strings.TrimSpace(data.UserID)
	addr, err := generateAddress(req.Context(), data.UserID, data.Currency, h.shard, h.storage, h.blockchain, h.hotWalletAddress)
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("generate address err: %v", err))
		return
	}
	res := struct {
		Address string `json:"address"`
	}{Address: addr}
	resp.Header().Add("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)
	err = json.NewEncoder(resp).Encode(res)
	if err != nil {
		log.Errorf("json encode error: %v", err)
	}
}

func (h *Handler) getAddresses(resp http.ResponseWriter, req *http.Request) {
	userID := req.URL.Query().Get("user_id")
	if userID == "" {
		writeHttpError(resp, http.StatusBadRequest, "need to provide user ID")
		return
	}
	addresses, err := getAddresses(req.Context(), userID, h.storage)
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("get addresses err: %v", err))
		return
	}
	resp.Header().Add("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)
	err = json.NewEncoder(resp).Encode(addresses)
	if err != nil {
		log.Errorf("json encode error: %v", err)
	}
}

func externalMessageHash(msg *tlb.ExternalMessage) string {
	if msg == nil {
		return ""
	}
	return fmt.Sprintf("%x", msg.NormalizedHash())
}

func writeConfirmationUnknown(resp http.ResponseWriter, currency string, msg *tlb.ExternalMessage, err error) {
	resp.Header().Set("Content-Type", "application/json")
	resp.WriteHeader(http.StatusAccepted)
	_ = json.NewEncoder(resp).Encode(map[string]interface{}{
		"success":             false,
		"currency":            currency,
		"submitted":           "unknown",
		"confirmation_status": "broadcast",
		"message_hash":        externalMessageHash(msg),
		"error":               err.Error(),
		"note":                "Broadcast result is uncertain. Check the message hash and chain history before retrying.",
	})
}

func sendExternalTransaction(ctx context.Context, bc blockchain, msg *tlb.ExternalMessage) error {
	return bc.SendExternalMessage(ctx, msg)
}

func (h *Handler) directTONWithdrawal(resp http.ResponseWriter, req *http.Request) {
	var body WithdrawalRequest
	if err := json.NewDecoder(req.Body).Decode(&body); err != nil {
		writeHttpError(resp, http.StatusBadRequest, fmt.Sprintf("decode payload err: %v", err))
		return
	}

	if body.Currency != core.TonSymbol {
		writeHttpError(resp, http.StatusBadRequest, "only TON withdrawals are supported")
		return
	}

	w, err := convertWithdrawal(body)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, fmt.Sprintf("convert withdrawal err: %v", err))
		return
	}

	if h.tonHotWallet == nil {
		writeHttpError(resp, http.StatusInternalServerError, "TON hot wallet is not initialized")
		return
	}

	task := core.ExternalWithdrawalTask{
		QueryID:       0,
		Currency:      core.TonSymbol,
		Amount:        w.Amount,
		Destination:   w.Destination,
		Bounceable:    w.Bounceable,
		Comment:       w.Comment,
		BinaryComment: body.BinaryComment,
	}

	msg := core.BuildTonWithdrawalMessage(task)

	h.mutex.Lock()
	defer h.mutex.Unlock()

	extMsg, err := h.tonHotWallet.BuildExternalMessageForMany(
		req.Context(),
		[]*wallet.Message{msg},
	)
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("build TON withdrawal message err: %v", err))
		return
	}

	if err := sendExternalTransaction(req.Context(), h.blockchain, extMsg); err != nil {
		writeConfirmationUnknown(resp, core.TonSymbol, extMsg, err)
		return
	}

	resp.Header().Set("Content-Type", "application/json")
	resp.WriteHeader(http.StatusAccepted)
	_ = json.NewEncoder(resp).Encode(map[string]interface{}{
		"success":             true,
		"submitted":           true,
		"confirmation_status": "broadcast",
		"message_hash":        externalMessageHash(extMsg),
		"currency":            core.TonSymbol,
		"amount":              body.Amount,
		"destination":         body.Destination,
	})
}

// USDT requires 0.10 TON attached to the Jetton transfer,
// plus 0.05 TON fee margin and 0.05 TON protected reserve.
func requiredUSDTMainTONBalance() *big.Int {
	required := new(big.Int).Set(config.JettonTransferTonAmount.Nano())
	required.Add(required, big.NewInt(100_000_000))
	return required
}

func (h *Handler) verifyUSDTJettonWalletOnChain(
	ctx context.Context,
	owner *address.Address,
	jettonWallet *address.Address,
	master *address.Address,
) error {
	if h.blockchain == nil || owner == nil || jettonWallet == nil || master == nil {
		return fmt.Errorf("USDT wallet verification inputs are incomplete")
	}

	block, err := h.blockchain.CurrentMasterchainInfo(ctx)
	if err != nil {
		return fmt.Errorf("read current blockchain state: %w", err)
	}

	account, err := h.blockchain.GetAccount(ctx, block, jettonWallet)
	if err != nil {
		return fmt.Errorf("read USDT Jetton wallet account: %w", err)
	}
	if account == nil || !account.IsActive || account.Data == nil {
		return fmt.Errorf("USDT Jetton wallet is not active on-chain")
	}

	result, err := h.blockchain.RunGetMethod(
		ctx, block, jettonWallet, "get_wallet_data",
	)
	if err != nil {
		return fmt.Errorf("read USDT get_wallet_data: %w", err)
	}
	if result == nil || len(result.AsTuple()) != 4 {
		return fmt.Errorf("invalid USDT get_wallet_data response")
	}

	ownerSlice, err := result.Slice(1)
	if err != nil {
		return fmt.Errorf("read USDT Jetton owner: %w", err)
	}
	actualOwner, err := ownerSlice.LoadAddr()
	if err != nil || actualOwner == nil {
		return fmt.Errorf("invalid USDT Jetton owner")
	}

	masterSlice, err := result.Slice(2)
	if err != nil {
		return fmt.Errorf("read USDT Jetton master: %w", err)
	}
	actualMaster, err := masterSlice.LoadAddr()
	if err != nil || actualMaster == nil {
		return fmt.Errorf("invalid USDT Jetton master")
	}

	actualOwnerCore, err := core.AddressFromTonutilsAddress(actualOwner)
	if err != nil {
		return fmt.Errorf("convert on-chain Jetton owner: %w", err)
	}
	expectedOwnerCore, err := core.AddressFromTonutilsAddress(owner)
	if err != nil {
		return fmt.Errorf("convert expected Jetton owner: %w", err)
	}
	actualMasterCore, err := core.AddressFromTonutilsAddress(actualMaster)
	if err != nil {
		return fmt.Errorf("convert on-chain Jetton master: %w", err)
	}
	expectedMasterCore, err := core.AddressFromTonutilsAddress(master)
	if err != nil {
		return fmt.Errorf("convert configured Jetton master: %w", err)
	}

	if actualOwnerCore != expectedOwnerCore {
		return fmt.Errorf("USDT Jetton wallet owner does not match expected owner")
	}
	if actualMasterCore != expectedMasterCore {
		return fmt.Errorf("USDT Jetton wallet belongs to a different master")
	}

	return nil
}

func (h *Handler) verifyMainUSDTWallet(
	ctx context.Context,
) (core.JettonWallet, *address.Address, error) {
	if h.storage == nil {
		return core.JettonWallet{}, nil, fmt.Errorf("storage is not initialized")
	}
	if h.tonHotWallet == nil {
		return core.JettonWallet{}, nil, fmt.Errorf("TON hot wallet is not initialized")
	}

	jettonConfig, ok := config.Config.Jettons["USDT"]
	if !ok || jettonConfig.Master == nil {
		return core.JettonWallet{}, nil, fmt.Errorf("USDT master contract is not configured")
	}

	jw, ok := h.jettonHotWallets["USDT"]
	if !ok || jw.Address == nil || jw.Currency != "USDT" {
		return core.JettonWallet{}, nil, fmt.Errorf("USDT hot wallet is not initialized correctly")
	}

	derived, err := h.blockchain.GetJettonWalletAddress(
		ctx, h.tonHotWallet.Address(), jettonConfig.Master,
	)
	if err != nil {
		return core.JettonWallet{}, nil, fmt.Errorf("derive main USDT Jetton wallet: %w", err)
	}

	derivedCore, err := core.AddressFromTonutilsAddress(derived)
	if err != nil {
		return core.JettonWallet{}, nil, fmt.Errorf("convert derived main USDT wallet: %w", err)
	}
	configuredCore, err := core.AddressFromTonutilsAddress(jw.Address)
	if err != nil {
		return core.JettonWallet{}, nil, fmt.Errorf("convert configured main USDT wallet: %w", err)
	}
	if derivedCore != configuredCore {
		return core.JettonWallet{}, nil, fmt.Errorf("configured main USDT wallet does not match the derived wallet")
	}

	saved, found, err := h.storage.GetJettonWallet(ctx, derivedCore)
	if err != nil {
		return core.JettonWallet{}, nil, fmt.Errorf("load main USDT wallet record: %w", err)
	}
	if !found || saved == nil {
		return core.JettonWallet{}, nil, fmt.Errorf("main USDT Jetton wallet is not registered")
	}
	if saved.Type != core.JettonHotWallet ||
		saved.Currency != "USDT" ||
		saved.Address != derivedCore {
		return core.JettonWallet{}, nil, fmt.Errorf("main USDT wallet record has an incorrect type, currency, or address")
	}

	if err := h.verifyUSDTJettonWalletOnChain(
		ctx, h.tonHotWallet.Address(), derived, jettonConfig.Master,
	); err != nil {
		return core.JettonWallet{}, nil, fmt.Errorf("verify main USDT wallet: %w", err)
	}

	return jw, jettonConfig.Master, nil
}

func (h *Handler) checkUSDTMainTONBalance(ctx context.Context) error {
	balance, _, err := h.blockchain.GetAccountCurrentState(
		ctx, h.tonHotWallet.Address(),
	)
	if err != nil {
		return fmt.Errorf("read main TON balance: %w", err)
	}

	required := requiredUSDTMainTONBalance()
	if balance == nil || balance.Cmp(required) < 0 {
		return fmt.Errorf(
			"main wallet needs at least 0.20 TON: 0.10 transfer amount, 0.05 fee margin, and 0.05 reserve",
		)
	}
	return nil
}

func (h *Handler) directUSDTWithdrawal(resp http.ResponseWriter, req *http.Request) {
	var body WithdrawalRequest
	if err := json.NewDecoder(req.Body).Decode(&body); err != nil {
		writeHttpError(resp, http.StatusBadRequest, fmt.Sprintf("decode payload err: %v", err))
		return
	}

	if body.Currency != "USDT" {
		writeHttpError(resp, http.StatusBadRequest, "only USDT withdrawals are supported")
		return
	}

	w, err := convertWithdrawal(body)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, fmt.Sprintf("convert withdrawal err: %v", err))
		return
	}

	// USDT uses six decimal places.
	scaled := w.Amount.Shift(6)
	if !scaled.Equal(scaled.Truncate(0)) {
		writeHttpError(resp, http.StatusBadRequest, "USDT amount cannot exceed 6 decimal places")
		return
	}

	if h.tonHotWallet == nil || h.blockchain == nil {
		writeHttpError(resp, http.StatusInternalServerError, "hot wallet or blockchain is not initialized")
		return
	}

	ctx := req.Context()
	destinationOwner := w.Destination.ToTonutilsAddressStd(0)

	jettonConfig, ok := config.Config.Jettons["USDT"]
	if !ok || jettonConfig.Master == nil {
		writeHttpError(resp, http.StatusInternalServerError, "USDT master contract is not configured")
		return
	}

	destinationJettonWallet, err := h.blockchain.GetJettonWalletAddress(
		ctx, destinationOwner, jettonConfig.Master,
	)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, "derive destination USDT wallet: "+err.Error())
		return
	}

	if err := h.verifyUSDTJettonWalletOnChain(
		ctx, destinationOwner, destinationJettonWallet, jettonConfig.Master,
	); err != nil {
		writeHttpError(resp, http.StatusBadRequest, "destination USDT wallet verification failed: "+err.Error())
		return
	}

	h.mutex.Lock()
	defer h.mutex.Unlock()

	jw, master, err := h.verifyMainUSDTWallet(ctx)
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, err.Error())
		return
	}

	if err := h.checkUSDTMainTONBalance(ctx); err != nil {
		writeHttpError(resp, http.StatusBadRequest, err.Error())
		return
	}

	liveUSDTBalance, err := h.blockchain.GetJettonBalanceByOwner(
		ctx, h.tonHotWallet.Address(), master,
	)
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, "read main USDT balance: "+err.Error())
		return
	}
	if liveUSDTBalance == nil || w.Amount.BigInt().Cmp(liveUSDTBalance) > 0 {
		writeHttpError(resp, http.StatusBadRequest, "insufficient live USDT balance")
		return
	}

	var queryIDBytes [8]byte
	if _, err := rand.Read(queryIDBytes[:]); err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("generate USDT query ID err: %v", err))
		return
	}
	queryID := int64(binary.BigEndian.Uint64(queryIDBytes[:]) & 0x7fffffffffffffff)
	if queryID == 0 {
		queryID = 1
	}

	task := core.ExternalWithdrawalTask{
		QueryID:       queryID,
		Currency:      "USDT",
		Amount:        w.Amount,
		Destination:   w.Destination,
		Bounceable:    w.Bounceable,
		Comment:       w.Comment,
		BinaryComment: body.BinaryComment,
	}

	msg := core.BuildJettonWithdrawalMessage(task, h.tonHotWallet, jw.Address)
	extMsg, err := h.tonHotWallet.BuildExternalMessageForMany(
		ctx, []*wallet.Message{msg},
	)
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("build USDT withdrawal message err: %v", err))
		return
	}

	if err := sendExternalTransaction(ctx, h.blockchain, extMsg); err != nil {
		writeConfirmationUnknown(resp, "USDT", extMsg, err)
		return
	}

	resp.Header().Set("Content-Type", "application/json")
	resp.WriteHeader(http.StatusAccepted)
	_ = json.NewEncoder(resp).Encode(map[string]interface{}{
		"success":             true,
		"submitted":           true,
		"confirmation_status": "broadcast",
		"message_hash":        externalMessageHash(extMsg),
		"currency":            "USDT",
		"amount":              body.Amount,
		"destination":         body.Destination,
	})
}

func (h *Handler) getSync(resp http.ResponseWriter, req *http.Request) {

	isSynced, utime, err := h.storage.IsActualBlockData(req.Context())
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("get sync from db err: %v", err))
		return
	}
	getSyncResponse := struct {
		IsSynced  bool  `json:"is_synced"`
		BlockTime int64 `json:"last_block_gen_utime"`
	}{
		IsSynced:  isSynced,
		BlockTime: utime,
	}

	resp.Header().Add("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)
	err = json.NewEncoder(resp).Encode(getSyncResponse)
	if err != nil {
		log.Errorf("json encode error: %v", err)
	}
}

func (h *Handler) getWithdrawalStatus(resp http.ResponseWriter, req *http.Request) {
	ids := req.URL.Query().Get("id")
	if ids == "" {
		writeHttpError(resp, http.StatusBadRequest, "need to provide request ID")
		return
	}
	id, err := strconv.ParseInt(ids, 10, 64)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, fmt.Sprintf("convert request ID err: %v", err))
		return
	}
	status, err := h.storage.GetExternalWithdrawalStatus(req.Context(), id)
	if errors.Is(err, core.ErrNotFound) {
		writeHttpError(resp, http.StatusBadRequest, "request ID not found")
		return
	}
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("get external withdrawal status err: %v", err))
		return
	}
	resp.Header().Add("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)

	res := WithdrawalStatusResponse{
		UserID:  status.UserID,
		QueryID: status.QueryID,
		Status:  status.Status,
	}

	if status.TxHash != nil {
		res.TxHash = fmt.Sprintf("%x", status.TxHash)
	}

	err = json.NewEncoder(resp).Encode(res)
	if err != nil {
		log.Errorf("json encode error: %v", err)
	}
}

func (h *Handler) getIncome(resp http.ResponseWriter, req *http.Request) {
	id := req.URL.Query().Get("user_id")
	if id == "" {
		writeHttpError(resp, http.StatusBadRequest, "need to provide user ID")
		return
	}
	totalIncomes, err := h.storage.GetIncome(req.Context(), id, config.Config.IsDepositSideCalculation)
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("get income err: %v", err))
		return
	}
	resp.Header().Add("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)
	err = json.NewEncoder(resp).Encode(convertIncome(h.storage, totalIncomes))
	if err != nil {
		log.Errorf("json encode error: %v", err)
	}
}

func (h *Handler) getIncomeHistory(resp http.ResponseWriter, req *http.Request) {
	id := req.URL.Query().Get("user_id")
	if id == "" {
		writeHttpError(resp, http.StatusBadRequest, "need to provide user ID")
		return
	}
	currency := req.URL.Query().Get("currency")
	if currency == "" {
		writeHttpError(resp, http.StatusBadRequest, "need to provide currency")
		return
	}
	if !isValidCurrency(currency) {
		writeHttpError(resp, http.StatusBadRequest, "invalid currency type")
		return
	}
	limit, err := strconv.Atoi(req.URL.Query().Get("limit"))
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, "invalid limit parameter")
		return
	}
	offset, err := strconv.Atoi(req.URL.Query().Get("offset"))
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, "invalid offset parameter")
		return
	}

	ascOrder := false
	sort := strings.ToLower(req.URL.Query().Get("sort_order"))
	if sort == "asc" {
		ascOrder = true
	} else if sort != "" && sort != "desc" {
		writeHttpError(resp, http.StatusBadRequest, "invalid sort order")
		return
	}

	history, err := h.storage.GetIncomeHistory(req.Context(), id, currency, limit, offset, ascOrder)
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("get history err: %v", err))
		return
	}
	resp.Header().Add("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)
	err = json.NewEncoder(resp).Encode(convertHistory(h.storage, currency, history))
	if err != nil {
		log.Errorf("json encode error: %v", err)
	}
}

func (h *Handler) serviceTonWithdrawal(resp http.ResponseWriter, req *http.Request) {
	var body ServiceTonWithdrawalRequest
	err := json.NewDecoder(req.Body).Decode(&body)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, fmt.Sprintf("decode payload err: %v", err))
		return
	}
	w, err := convertTonServiceWithdrawal(h.storage, body)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, fmt.Sprintf("convert service withdrawal err: %v", err))
		return
	}
	memo, err := h.storage.SaveServiceWithdrawalRequest(req.Context(), w)
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("save service withdrawal request err: %v", err))
		return
	}
	var response = struct {
		Memo uuid.UUID `json:"memo"`
	}{
		Memo: memo,
	}
	resp.Header().Add("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)
	err = json.NewEncoder(resp).Encode(response)
	if err != nil {
		log.Errorf("json encode error: %v", err)
	}
}

func (h *Handler) serviceJettonWithdrawal(resp http.ResponseWriter, req *http.Request) {
	var body ServiceJettonWithdrawalRequest
	err := json.NewDecoder(req.Body).Decode(&body)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, fmt.Sprintf("decode payload err: %v", err))
		return
	}
	w, err := convertJettonServiceWithdrawal(h.storage, body)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, fmt.Sprintf("convert service withdrawal err: %v", err))
		return
	}
	memo, err := h.storage.SaveServiceWithdrawalRequest(req.Context(), w)
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("save service withdrawal request err: %v", err))
		return
	}
	var response = struct {
		Memo uuid.UUID `json:"memo"`
	}{
		Memo: memo,
	}
	resp.Header().Add("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)
	err = json.NewEncoder(resp).Encode(response)
	if err != nil {
		log.Errorf("json encode error: %v", err)
	}
}

func (h *Handler) getMetrics(resp http.ResponseWriter, req *http.Request) {
	buf := new(bytes.Buffer)
	for _, m := range metrics.AllMetrics {
		err := m.Print(buf)
		if err != nil {
			writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("get metrics err: %v", err.Error()))
			return
		}
	}
	resp.Header().Add("Content-Type", "application/text")
	resp.WriteHeader(http.StatusOK)
	_, err := resp.Write(buf.Bytes())
	if err != nil {
		log.Errorf("buffer writing error: %v", err)
	}
}

func (h *Handler) getIncomeByTx(resp http.ResponseWriter, req *http.Request) {
	txHash := strings.ToLower(req.URL.Query().Get("tx_hash"))
	hash, err := hex.DecodeString(txHash)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, fmt.Sprintf("get tx hash err: %v", err.Error()))
		return
	}
	if len(hash) != 32 {
		writeHttpError(resp, http.StatusBadRequest, "invalid hash len")
		return
	}
	oneIncome, currency, err := h.storage.GetIncomeByTx(req.Context(), hash)
	if errors.Is(err, core.ErrNotFound) {
		writeHttpError(resp, http.StatusNotFound, "transaction not found")
		return
	}
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("get income by tx err: %v", err))
		return
	}
	resp.Header().Add("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)
	res := GetIncomeByTxResponse{Currency: currency, Income: convertOneIncome(h.storage, currency, *oneIncome)}
	err = json.NewEncoder(resp).Encode(res)
	if err != nil {
		log.Errorf("json encode error: %v", err)
	}
}

func (h *Handler) getBalance(resp http.ResponseWriter, req *http.Request) {

	currency := req.URL.Query().Get("currency")
	if currency == "" {
		writeHttpError(resp, http.StatusBadRequest, "need to provide currency")
		return
	}
	if !isValidCurrency(currency) {
		writeHttpError(resp, http.StatusBadRequest, "invalid currency type")
		return
	}

	var (
		tonWalletAddress core.Address
		err              error
		balance          *big.Int
		status           tlb.AccountStatus
		res              GetBalanceResponse
	)

	addr := req.URL.Query().Get("address")
	if addr != "" {
		tonWalletAddress, _, err = validateAddress(addr)
		if err != nil {
			writeHttpError(resp, http.StatusBadRequest, fmt.Sprintf("invalid address: %s", err.Error()))
			return
		}
	} else {
		tonWalletAddress = core.AddressMustFromTonutilsAddress(&h.hotWalletAddress)
		amounts, err := h.storage.GetTotalWithdrawalAmounts(req.Context(), currency)
		if err != nil {
			writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("get total withdrawal amounts err: %v", err))
			return
		}
		res.PendingAmount = amounts.Pending.String()
		res.ProcessingAmount = amounts.Processing.String()
	}

	if currency == core.TonSymbol {

		balance, status, err = h.blockchain.GetAccountCurrentState(req.Context(), tonWalletAddress.ToTonutilsAddressStd(0))
		if err != nil {
			writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("get TON balance err: %v", err))
			return
		}
		res.Status = strings.ToLower(string(status))

	} else {

		jetton, _ := config.Config.Jettons[currency] // currency validate earlier
		balance, err = h.blockchain.GetJettonBalanceByOwner(req.Context(), tonWalletAddress.ToTonutilsAddressStd(0), jetton.Master)
		if err != nil {
			writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("get jetton balance err: %v", err))
			return
		}

	}

	resp.Header().Add("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)
	res.Balance = balance.String()
	err = json.NewEncoder(resp).Encode(res)
	if err != nil {
		log.Errorf("json encode error: %v", err)
	}

}

func (h *Handler) getResolve(resp http.ResponseWriter, req *http.Request) {

	domain := req.URL.Query().Get("domain")
	if domain == "" {
		writeHttpError(resp, http.StatusBadRequest, "invalid domain")
		return
	}

	addr, err := h.blockchain.DnsResolveSmc(req.Context(), domain)
	if errors.Is(err, core.ErrNotFound) {
		writeHttpError(resp, http.StatusNotFound, "smart contract DNS record not found")
		return
	}
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, fmt.Sprintf("get DNS record err: %v", err))
		return
	}

	addr.SetTestnetOnly(config.Config.Testnet)
	addr.SetBounce(true)

	resp.Header().Add("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)
	res := ResolveResponse{Address: addr.String()}
	err = json.NewEncoder(resp).Encode(res)
	if err != nil {
		log.Errorf("json encode error: %v", err)
	}

}

func RegisterHandlers(mux *http.ServeMux, h *Handler) {
	mux.HandleFunc("/v1/admin/sweep-to-main", recoverMiddleware(authMiddleware(post(h.sweepToMain))))
	mux.HandleFunc("/v1/admin/usdt-sweep-to-main", recoverMiddleware(authMiddleware(post(h.sweepToMain))))
	mux.HandleFunc("/v1/admin/sweep-preview", recoverMiddleware(authMiddleware(post(h.sweepPreview))))
	mux.HandleFunc("/v1/address/new", recoverMiddleware(authMiddleware(post(h.getNewAddress))))
	mux.HandleFunc("/v1/address/all", recoverMiddleware(authMiddleware(get(h.getAddresses))))
	mux.HandleFunc("/v1/withdrawal/direct-ton", recoverMiddleware(authMiddleware(post(h.directTONWithdrawal))))
	mux.HandleFunc("/v1/withdrawal/direct-usdt", recoverMiddleware(authMiddleware(post(h.directUSDTWithdrawal))))
	mux.HandleFunc("/v1/withdrawal/service/ton", recoverMiddleware(authMiddleware(post(h.serviceTonWithdrawal))))
	mux.HandleFunc("/v1/withdrawal/service/jetton", recoverMiddleware(authMiddleware(post(h.serviceJettonWithdrawal))))
	mux.HandleFunc("/v1/withdrawal/status", recoverMiddleware(authMiddleware(get(h.getWithdrawalStatus))))
	mux.HandleFunc("/v1/system/sync", recoverMiddleware(get(h.getSync)))
	mux.HandleFunc("/v1/income", recoverMiddleware(authMiddleware(get(h.getIncome))))
	mux.HandleFunc("/v1/deposit/history", recoverMiddleware(authMiddleware(get(h.getIncomeHistory))))
	mux.HandleFunc("/v1/deposit/income", recoverMiddleware(authMiddleware(get(h.getIncomeByTx))))
	mux.HandleFunc("/v1/balance", recoverMiddleware(authMiddleware(get(h.getBalance))))
	mux.HandleFunc("/v1/resolve", recoverMiddleware(authMiddleware(get(h.getResolve))))
	mux.HandleFunc("/metrics", recoverMiddleware(get(h.getMetrics)))
}

func generateAddress(
	ctx context.Context,
	userID string,
	currency string,
	shard byte,
	dbConn storage,
	bc blockchain,
	hotWalletAddress address.Address,
) (
	string,
	error,
) {
	subwalletID, err := dbConn.GetLastSubwalletID(ctx)
	if err != nil {
		return "", err
	}
	var res string
	if currency == core.TonSymbol {
		w, id, err := bc.GenerateSubWallet(config.Config.Seed, shard, subwalletID+1)
		if err != nil {
			return "", err
		}
		a, err := core.AddressFromTonutilsAddress(w.Address())
		if err != nil {
			return "", err
		}
		err = dbConn.SaveTonWallet(ctx,
			core.WalletData{
				SubwalletID: id,
				UserID:      userID,
				Currency:    core.TonSymbol,
				Type:        core.TonDepositWallet,
				Address:     a,
			},
		)
		if err != nil {
			return "", err
		}
		res = a.ToUserFormat()
	} else {
		jetton, ok := config.Config.Jettons[currency]
		if !ok {
			return "", fmt.Errorf("jetton address not found")
		}
		proxy, addr, err := bc.GenerateDepositJettonWalletForProxy(ctx, shard, &hotWalletAddress, jetton.Master, subwalletID+1)
		if err != nil {
			return "", err
		}
		jettonWalletAddr, err := core.AddressFromTonutilsAddress(addr)
		if err != nil {
			return "", err
		}
		proxyAddr, err := core.AddressFromTonutilsAddress(proxy.Address())
		if err != nil {
			return "", err
		}
		err = dbConn.SaveJettonWallet(
			ctx,
			proxyAddr,
			core.WalletData{
				UserID:      userID,
				SubwalletID: proxy.SubwalletID,
				Currency:    currency,
				Type:        core.JettonDepositWallet,
				Address:     jettonWalletAddr,
			},
			false,
		)
		if err != nil {
			return "", err
		}
		res = jettonWalletAddr.ToUserFormat()
	}
	return res, nil
}

func getAddresses(ctx context.Context, userID string, dbConn storage) (GetAddressesResponse, error) {
	var res = GetAddressesResponse{
		Addresses: []WalletAddress{},
	}
	tonAddr, err := dbConn.GetTonWalletsAddresses(ctx, userID, []core.WalletType{core.TonDepositWallet})
	if err != nil {
		return GetAddressesResponse{}, err
	}
	jettonAddr, err := dbConn.GetJettonOwnersAddresses(ctx, userID, []core.WalletType{core.JettonDepositWallet})
	if err != nil {
		return GetAddressesResponse{}, err
	}
	for _, a := range tonAddr {
		res.Addresses = append(res.Addresses, WalletAddress{Address: a.ToUserFormat(), Currency: core.TonSymbol})
	}
	for _, a := range jettonAddr {
		res.Addresses = append(res.Addresses, WalletAddress{Address: a.Address.ToUserFormat(), Currency: a.Currency})
	}
	return res, nil
}

func isValidCommentLen(comment string) bool {
	return len(comment) < config.MaxCommentLength
}

func isValidCurrency(cur string) bool {
	if _, ok := config.Config.Jettons[cur]; ok || cur == core.TonSymbol {
		return true
	}
	return false
}

func convertWithdrawal(w WithdrawalRequest) (core.WithdrawalRequest, error) {

	if !isValidCurrency(w.Currency) {
		return core.WithdrawalRequest{}, fmt.Errorf("invalid currency")
	}

	addr, bounceable, err := validateAddress(w.Destination)
	if err != nil {
		return core.WithdrawalRequest{}, fmt.Errorf("invalid destination address: %v", err)
	}

	if !(w.Amount.Cmp(decimal.New(0, 0)) == 1) {
		return core.WithdrawalRequest{}, fmt.Errorf("amount must be > 0")
	}

	if w.Comment != "" && w.BinaryComment != "" {
		return core.WithdrawalRequest{}, fmt.Errorf("only one type of comment can be specified (comment OR binary comment)")
	}

	if !isValidCommentLen(w.Comment) || !isValidCommentLen(w.BinaryComment) {
		return core.WithdrawalRequest{}, fmt.Errorf("too long comment, max length allowed: %d", config.MaxCommentLength)
	}

	res := core.WithdrawalRequest{
		UserID:      w.UserID,
		QueryID:     w.QueryID,
		Currency:    w.Currency,
		Amount:      w.Amount,
		Destination: addr,
		Bounceable:  bounceable,
		Comment:     w.Comment,
		IsInternal:  false,
	}

	if w.BinaryComment != "" {
		_, err = boc.BitStringFromFiftHex(w.BinaryComment)
		if err != nil {
			return core.WithdrawalRequest{}, fmt.Errorf("decode binary comment error: %v", err)
		}
		res.BinaryComment = w.BinaryComment
	}

	return res, nil
}

func convertTonServiceWithdrawal(s storage, w ServiceTonWithdrawalRequest) (core.ServiceWithdrawalRequest, error) {
	from, _, err := validateAddress(w.From)
	if err != nil {
		return core.ServiceWithdrawalRequest{}, fmt.Errorf("invalid from address: %v", err)
	}
	t, ok := s.GetWalletType(from)
	if !ok {
		return core.ServiceWithdrawalRequest{}, fmt.Errorf("unknown deposit address")
	}
	if t != core.JettonOwner {
		return core.ServiceWithdrawalRequest{},
			fmt.Errorf("service withdrawal allowed only for Jetton deposit owner")
	}
	return core.ServiceWithdrawalRequest{
		From: from,
	}, nil
}

func convertJettonServiceWithdrawal(s storage, w ServiceJettonWithdrawalRequest) (core.ServiceWithdrawalRequest, error) {
	from, _, err := validateAddress(w.Owner)
	if err != nil {
		return core.ServiceWithdrawalRequest{}, fmt.Errorf("invalid from address: %v", err)
	}
	t, ok := s.GetWalletType(from)
	if !ok {
		return core.ServiceWithdrawalRequest{}, fmt.Errorf("unknown deposit address")
	}
	if t != core.JettonOwner && t != core.TonDepositWallet {
		return core.ServiceWithdrawalRequest{},
			fmt.Errorf("service withdrawal allowed only for Jetton deposit owner or TON deposit")
	}
	jetton, _, err := validateAddress(w.JettonMaster)
	if err != nil {
		return core.ServiceWithdrawalRequest{}, fmt.Errorf("invalid jetton master address: %v", err)
	}
	// currency type checks by withdrawal processor
	return core.ServiceWithdrawalRequest{
		From:         from,
		JettonMaster: &jetton,
	}, nil
}

func convertIncome(dbConn storage, totalIncomes []core.TotalIncome) GetIncomeResponse {
	var res = GetIncomeResponse{
		TotalIncomes: []totalIncome{},
	}
	if config.Config.IsDepositSideCalculation {
		res.Side = core.SideDeposit
	} else {
		res.Side = core.SideHotWallet
	}

	for _, b := range totalIncomes {
		totIncome := totalIncome{
			Amount:   b.Amount.String(),
			Currency: b.Currency,
		}
		if b.Currency == core.TonSymbol {
			totIncome.Address = b.Deposit.ToUserFormat()
		} else {
			owner := dbConn.GetOwner(b.Deposit)
			if owner == nil {
				// TODO: remove fatal
				log.Fatalf("can not find owner for deposit: %s", b.Deposit.ToUserFormat())
			}
			totIncome.Address = owner.ToUserFormat()
		}
		res.TotalIncomes = append(res.TotalIncomes, totIncome)
	}
	return res
}

func convertOneIncome(dbConn storage, currency string, oneIncome core.ExternalIncome) income {
	inc := income{
		TxHash: fmt.Sprintf("%x", oneIncome.TxHash),
	}
	if currency == core.TonSymbol {
		inc.DepositAddress = oneIncome.To.ToUserFormat()
	} else {
		owner := dbConn.GetOwner(oneIncome.To)
		if owner == nil {
			// TODO: remove fatal
			log.Fatalf("can not find owner for deposit: %s", oneIncome.To.ToUserFormat())
		}
		inc.DepositAddress = owner.ToUserFormat()
	}
	// show only std address
	if len(oneIncome.From) == 32 && oneIncome.FromWorkchain != nil {
		addr := address.NewAddress(0, byte(*oneIncome.FromWorkchain), oneIncome.From)
		addr.SetTestnetOnly(config.Config.Testnet)
		inc.SourceAddress = addr.String()
	}
	return inc
}

func convertHistory(dbConn storage, currency string, incomes []core.ExternalIncome) GetHistoryResponse {
	var res = GetHistoryResponse{
		Incomes: []income{},
	}
	for _, i := range incomes {
		inc := convertOneIncome(dbConn, currency, i)
		res.Incomes = append(res.Incomes, inc)
	}
	return res
}

func validateAddress(addr string) (core.Address, bool, error) {
	if addr == "" {
		return core.Address{}, false, fmt.Errorf("empty address")
	}
	a, err := address.ParseAddr(addr)
	if err != nil {
		return core.Address{}, false, fmt.Errorf("invalid address: %v", err)
	}
	if a.IsTestnetOnly() && !config.Config.Testnet {
		return core.Address{}, false, fmt.Errorf("address for testnet only")
	}
	if a.Workchain() != core.DefaultWorkchain {
		return core.Address{}, false, fmt.Errorf("address must be in %d workchain",
			core.DefaultWorkchain)
	}
	res, err := core.AddressFromTonutilsAddress(a)
	return res, a.IsBounceable(), err
}

type sweepToMainRequest struct {
	Currency      string          `json:"currency"`
	SourceAddress string          `json:"source_address"`
	Amount        json.RawMessage `json:"amount"`
}

func parseSweepAmount(raw json.RawMessage, decimals int32) (*big.Int, error) {
	value := strings.TrimSpace(string(raw))
	if value == "" || value == "null" {
		return nil, fmt.Errorf("amount is required")
	}
	if strings.HasPrefix(value, `"`) {
		var decoded string
		if err := json.Unmarshal(raw, &decoded); err != nil {
			return nil, fmt.Errorf("invalid amount")
		}
		value = strings.TrimSpace(decoded)
	}
	amount, err := decimal.NewFromString(value)
	if err != nil || !amount.GreaterThan(decimal.Zero) {
		return nil, fmt.Errorf("amount must be a positive number")
	}
	scaled := amount.Shift(decimals)
	if !scaled.Equal(scaled.Truncate(0)) {
		return nil, fmt.Errorf("amount has too many decimal places")
	}
	return scaled.BigInt(), nil
}

func (h *Handler) findSweepSubwallet(
	ctx context.Context,
	source core.Address,
	currency string,
) (*wallet.Wallet, *core.JettonProxy, error) {
	switch currency {
	case core.TonSymbol:
		if h.storage == nil {
			return nil, nil, fmt.Errorf("storage is not initialized")
		}
		if h.tonBasicWallet == nil {
			return nil, nil, fmt.Errorf("TON basic wallet is not initialized")
		}

		saved, found, err := h.storage.GetTonWalletByAddress(ctx, source)
		if err != nil {
			return nil, nil, fmt.Errorf("load TON deposit address: %w", err)
		}
		if !found {
			return nil, nil, fmt.Errorf("TON deposit address is not registered")
		}
		if saved.Type != core.TonDepositWallet || saved.Address != source {
			return nil, nil, fmt.Errorf("source address is not a registered TON deposit wallet")
		}

		candidate, err := h.tonBasicWallet.GetSubwallet(saved.SubwalletID)
		if err != nil {
			return nil, nil, fmt.Errorf("derive TON subwallet %d: %w", saved.SubwalletID, err)
		}

		candidateAddress, err := core.AddressFromTonutilsAddress(candidate.Address())
		if err != nil {
			return nil, nil, fmt.Errorf("convert derived TON address: %w", err)
		}
		if candidateAddress != source {
			return nil, nil, fmt.Errorf("registered TON address does not match its signing subwallet")
		}

		return candidate, nil, nil

	case "USDT":
		if h.tonHotWallet == nil {
			return nil, nil, fmt.Errorf("TON hot wallet is not initialized")
		}
		if h.blockchain == nil {
			return nil, nil, fmt.Errorf("blockchain connection is not initialized")
		}

		jettonConfig, ok := config.Config.Jettons["USDT"]
		if !ok || jettonConfig.Master == nil {
			return nil, nil, fmt.Errorf("USDT master contract is not configured")
		}

		hotOwner, err := core.AddressFromTonutilsAddress(h.tonHotWallet.Address())
		if err != nil {
			return nil, nil, fmt.Errorf("convert configured hot-wallet owner: %w", err)
		}

		configuredMaster, err := core.AddressFromTonutilsAddress(jettonConfig.Master)
		if err != nil {
			return nil, nil, fmt.Errorf("convert configured USDT master: %w", err)
		}

		block, err := h.blockchain.CurrentMasterchainInfo(ctx)
		if err != nil {
			return nil, nil, fmt.Errorf("read current blockchain state: %w", err)
		}

		sourceAddress := source.ToTonutilsAddressStd(0)

		// Accept an actual USDT Jetton wallet or its TON owner proxy.
		walletData, walletErr := h.blockchain.RunGetMethod(
			ctx, block, sourceAddress, "get_wallet_data",
		)

		var ownerAddress *address.Address
		suppliedJettonWallet := walletErr == nil

		if walletErr != nil {
			// The supplied address will be verified as a Bicycle proxy below.
			ownerAddress = sourceAddress
		} else {
			if walletData == nil || len(walletData.AsTuple()) != 4 {
				return nil, nil, fmt.Errorf("invalid USDT get_wallet_data response")
			}

			ownerSlice, err := walletData.Slice(1)
			if err != nil {
				return nil, nil, fmt.Errorf("read USDT wallet owner: %w", err)
			}
			ownerAddress, err = ownerSlice.LoadAddr()
			if err != nil || ownerAddress == nil {
				return nil, nil, fmt.Errorf("invalid USDT wallet owner address")
			}

			masterSlice, err := walletData.Slice(2)
			if err != nil {
				return nil, nil, fmt.Errorf("read USDT wallet master: %w", err)
			}
			actualMaster, err := masterSlice.LoadAddr()
			if err != nil || actualMaster == nil {
				return nil, nil, fmt.Errorf("invalid USDT Jetton master address")
			}

			actualMasterCore, err := core.AddressFromTonutilsAddress(actualMaster)
			if err != nil {
				return nil, nil, fmt.Errorf("convert on-chain USDT master: %w", err)
			}
			if actualMasterCore != configuredMaster {
				return nil, nil, fmt.Errorf("source Jetton wallet belongs to a different token master")
			}
		}

		// Read the actual proxy state from the chain. No database record or
		// guessed subwallet ID is used.
		ownerAccount, err := h.blockchain.GetAccount(ctx, block, ownerAddress)
		if err != nil {
			return nil, nil, fmt.Errorf("read USDT owner proxy account: %w", err)
		}
		if ownerAccount == nil || !ownerAccount.IsActive || ownerAccount.Data == nil {
			return nil, nil, fmt.Errorf("USDT owner proxy is not an active on-chain account")
		}

		proxyData, parseErr := ownerAccount.Data.BeginParse()
		if parseErr != nil {
			return nil, nil, fmt.Errorf("parse USDT owner proxy data: %w", parseErr)
		}

		embeddedOwner, err := proxyData.LoadAddr()
		if err != nil || embeddedOwner == nil {
			return nil, nil, fmt.Errorf("cannot read proxy signing owner from on-chain data")
		}

		subwalletID, err := proxyData.LoadUInt(32)
		if err != nil {
			return nil, nil, fmt.Errorf("cannot read proxy subwallet ID from on-chain data")
		}

		embeddedOwnerCore, err := core.AddressFromTonutilsAddress(embeddedOwner)
		if err != nil {
			return nil, nil, fmt.Errorf("convert proxy signing owner: %w", err)
		}
		if embeddedOwnerCore != hotOwner {
			return nil, nil, fmt.Errorf("USDT proxy is not controlled by the configured Bicycle hot wallet")
		}

		proxy, err := core.NewJettonProxy(
			uint32(subwalletID),
			h.tonHotWallet.Address(),
		)
		if err != nil {
			return nil, nil, fmt.Errorf("rebuild USDT signing proxy: %w", err)
		}

		derivedOwner, err := core.AddressFromTonutilsAddress(proxy.Address())
		if err != nil {
			return nil, nil, fmt.Errorf("convert derived USDT proxy address: %w", err)
		}

		actualOwner, err := core.AddressFromTonutilsAddress(ownerAddress)
		if err != nil {
			return nil, nil, fmt.Errorf("convert on-chain USDT owner address: %w", err)
		}

		if derivedOwner != actualOwner {
			return nil, nil, fmt.Errorf("on-chain USDT owner does not match the rebuilt Bicycle signing proxy")
		}

		derivedJettonWallet, err := h.blockchain.GetJettonWalletAddress(
			ctx,
			proxy.Address(),
			jettonConfig.Master,
		)
		if err != nil {
			return nil, nil, fmt.Errorf("derive Bicycle USDT Jetton wallet: %w", err)
		}

		derivedJettonAddress, err := core.AddressFromTonutilsAddress(derivedJettonWallet)
		if err != nil {
			return nil, nil, fmt.Errorf("convert derived USDT Jetton wallet: %w", err)
		}

		if suppliedJettonWallet && derivedJettonAddress != source {
			return nil, nil, fmt.Errorf("source USDT wallet does not match the verified Bicycle proxy")
		}

		if err := h.verifyUSDTJettonWalletOnChain(
			ctx, proxy.Address(), derivedJettonWallet, jettonConfig.Master,
		); err != nil {
			return nil, nil, fmt.Errorf("verify source USDT Jetton wallet: %w", err)
		}

		return nil, proxy, nil

	default:
		return nil, nil, fmt.Errorf("unsupported currency: %s", currency)
	}
}

func verifySweepExecution(tx *tlb.Transaction) error {
	if tx == nil {
		return fmt.Errorf("transaction missing")
	}
	var d *tlb.TransactionDescriptionOrdinary
	switch v := tx.Description.(type) {
	case tlb.TransactionDescriptionOrdinary:
		d = &v
	case *tlb.TransactionDescriptionOrdinary:
		d = v
	default:
		return fmt.Errorf("unexpected transaction description")
	}
	if d == nil || d.Aborted {
		return fmt.Errorf("transaction aborted")
	}
	switch v := d.ComputePhase.Phase.(type) {
	case tlb.ComputePhaseVM:
		if !v.Success {
			return fmt.Errorf("compute phase failed")
		}
	case *tlb.ComputePhaseVM:
		if v == nil || !v.Success {
			return fmt.Errorf("compute phase failed")
		}
	default:
		return fmt.Errorf("VM compute phase not successful")
	}
	x := d.ActionPhase
	if x == nil || !x.Valid || !x.Success || x.NoFunds ||
		x.SkippedActions != 0 || x.MessagesCreated == 0 {
		return fmt.Errorf("action phase failed")
	}
	return nil
}

func verifySweepOutput(tx *tlb.Transaction, destination *address.Address, expectedAmount *big.Int) error {
	if tx == nil || tx.IO.Out == nil {
		return fmt.Errorf("outgoing messages missing")
	}
	if destination == nil || expectedAmount == nil || expectedAmount.Sign() <= 0 {
		return fmt.Errorf("invalid expected destination or amount")
	}
	messages, err := tx.IO.Out.ToSlice()
	if err != nil {
		return fmt.Errorf("read outgoing messages: %w", err)
	}
	if len(messages) != 1 {
		return fmt.Errorf("expected one outgoing message, got %d", len(messages))
	}
	internal, ok := messages[0].Msg.(*tlb.InternalMessage)
	if !ok || internal == nil || internal.DstAddr == nil {
		return fmt.Errorf("outgoing message is not an internal transfer")
	}
	if !internal.DstAddr.Equals(destination) {
		return fmt.Errorf("outgoing destination mismatch")
	}
	actual := internal.Amount.Nano()
	if actual == nil || actual.Cmp(expectedAmount) != 0 {
		return fmt.Errorf("outgoing amount mismatch")
	}
	return nil
}

type sweepPreviewRequest struct {
	Currency      string `json:"currency"`
	SourceAddress string `json:"source_address"`
}

func (h *Handler) sweepPreview(resp http.ResponseWriter, req *http.Request) {
	if req.Method != http.MethodPost {
		writeHttpError(resp, http.StatusMethodNotAllowed, "POST required")
		return
	}

	var body sweepPreviewRequest
	decoder := json.NewDecoder(http.MaxBytesReader(resp, req.Body, 16*1024))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&body); err != nil {
		writeHttpError(resp, http.StatusBadRequest, "invalid preview request: "+err.Error())
		return
	}

	body.Currency = strings.ToUpper(strings.TrimSpace(body.Currency))
	body.SourceAddress = strings.TrimSpace(body.SourceAddress)
	if req.URL.Path == "/v1/admin/usdt-sweep-to-main" && body.Currency != "USDT" {
		writeHttpError(resp, http.StatusBadRequest, "this endpoint supports USDT only")
		return
	}

	if body.Currency != core.TonSymbol && body.Currency != "USDT" {
		writeHttpError(resp, http.StatusBadRequest, "currency must be TON or USDT")
		return
	}
	if body.SourceAddress == "" {
		writeHttpError(resp, http.StatusBadRequest, "source_address is required")
		return
	}
	if h.blockchain == nil {
		writeHttpError(resp, http.StatusInternalServerError, "blockchain connection is not initialized")
		return
	}

	source, _, err := validateAddress(body.SourceAddress)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, "invalid source address: "+err.Error())
		return
	}

	subwallet, proxy, err := h.findSweepSubwallet(req.Context(), source, body.Currency)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, err.Error())
		return
	}

	result := map[string]interface{}{
		"success":        true,
		"currency":       body.Currency,
		"source_address": body.SourceAddress,
		"registered":     true,
	}

	if body.Currency == "USDT" {
		if h.tonHotWallet == nil {
			writeHttpError(resp, http.StatusInternalServerError, "TON hot wallet is not initialized")
			return
		}

		jettonConfig, ok := config.Config.Jettons["USDT"]
		if !ok || jettonConfig.Master == nil {
			writeHttpError(resp, http.StatusInternalServerError, "USDT master contract is not configured")
			return
		}

		jettonWalletAddress, err := h.blockchain.GetJettonWalletAddress(
			req.Context(), proxy.Address(), jettonConfig.Master,
		)
		if err != nil || jettonWalletAddress == nil {
			writeHttpError(resp, http.StatusInternalServerError, "could not derive source USDT Jetton wallet: "+fmt.Sprint(err))
			return
		}
		result["jetton_wallet_address"] = jettonWalletAddress.String()

		usdtBalance, err := h.blockchain.GetJettonBalanceByOwner(
			req.Context(), proxy.Address(), jettonConfig.Master,
		)
		if err != nil || usdtBalance == nil {
			writeHttpError(resp, http.StatusInternalServerError, "could not verify live USDT balance")
			return
		}

		tonBalance, _, err := h.blockchain.GetAccountCurrentState(
			req.Context(), h.tonHotWallet.Address(),
		)
		if err != nil || tonBalance == nil {
			writeHttpError(resp, http.StatusInternalServerError, "could not verify hot-wallet TON fee balance")
			return
		}

		reserve := config.JettonTransferTonAmount.Nano()
		feeReady := tonBalance.Cmp(reserve) > 0
		sweepable := new(big.Int)
		if feeReady && usdtBalance.Sign() > 0 {
			sweepable.Set(usdtBalance)
		}

		result["usdt_balance"] = usdtBalance.String()
		result["sweepable_usdt"] = sweepable.String()
		result["ton_fee_balance"] = tonBalance.String()
		result["ton_fee_reserve"] = reserve.String()
		result["fee_ready"] = feeReady

		switch {
		case !feeReady:
			result["status"] = "insufficient_ton_for_fee"
		case usdtBalance.Sign() <= 0:
			result["status"] = "zero_usdt_balance"
		default:
			result["status"] = "ready"
		}
	} else {
		tonBalance, _, err := h.blockchain.GetAccountCurrentState(
			req.Context(), subwallet.Address(),
		)
		if err != nil || tonBalance == nil {
			writeHttpError(resp, http.StatusInternalServerError, "could not verify source TON balance")
			return
		}
		result["ton_balance"] = tonBalance.String()
		result["sweepable_ton"] = "0"
		result["status"] = "balance_verified"
	}

	resp.Header().Set("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(resp).Encode(result)
}

func (h *Handler) sweepToMain(resp http.ResponseWriter, req *http.Request) {
	if req.Method != http.MethodPost {
		writeHttpError(resp, http.StatusMethodNotAllowed, "POST required")
		return
	}

	var body sweepToMainRequest
	decoder := json.NewDecoder(http.MaxBytesReader(resp, req.Body, 16*1024))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&body); err != nil {
		writeHttpError(resp, http.StatusBadRequest, "invalid sweep request: "+err.Error())
		return
	}

	body.Currency = strings.ToUpper(strings.TrimSpace(body.Currency))
	body.SourceAddress = strings.TrimSpace(body.SourceAddress)
	log.Infof("[SWEEP] received currency=%s source=%s amount=%s", body.Currency, body.SourceAddress, strings.TrimSpace(string(body.Amount)))
	if body.Currency != core.TonSymbol && body.Currency != "USDT" {
		writeHttpError(resp, http.StatusBadRequest, "currency must be TON or USDT")
		return
	}
	if body.SourceAddress == "" {
		writeHttpError(resp, http.StatusBadRequest, "source_address is required")
		return
	}

	source, _, err := validateAddress(body.SourceAddress)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, "invalid source address: "+err.Error())
		return
	}

	decimals := int32(9)
	if body.Currency == "USDT" {
		decimals = 6
	}
	rawAmount, err := parseSweepAmount(body.Amount, decimals)
	if err != nil {
		writeHttpError(resp, http.StatusBadRequest, err.Error())
		return
	}

	if h.tonHotWallet == nil {
		writeHttpError(resp, http.StatusInternalServerError, "TON hot wallet is not initialized")
		return
	}
	mainAddress, err := core.AddressFromTonutilsAddress(&h.hotWalletAddress)
	if err != nil {
		writeHttpError(resp, http.StatusInternalServerError, "invalid configured main wallet address")
		return
	}

	log.Infof("[SWEEP] resolving source wallet currency=%s source=%s", body.Currency, body.SourceAddress)
	subwallet, proxy, err := h.findSweepSubwallet(req.Context(), source, body.Currency)
	if err != nil {
		log.Errorf("[SWEEP] source wallet resolution failed currency=%s source=%s error=%v", body.Currency, body.SourceAddress, err)
		writeHttpError(resp, http.StatusBadRequest, err.Error())
		return
	}
	log.Infof("[SWEEP] source wallet resolved currency=%s", body.Currency)

	h.mutex.Lock()
	defer h.mutex.Unlock()

	ctx := req.Context()

	confirmationStatus := "broadcast"
	responseNote := "Broadcast accepted by the Lite Server; on-chain inclusion is not yet verified."
	messageHash := ""
	jettonWalletAddress := ""

	if body.Currency == core.TonSymbol {
		balance, _, err := h.blockchain.GetAccountCurrentState(ctx, subwallet.Address())
		if err != nil {
			writeHttpError(resp, http.StatusInternalServerError, "read source TON balance: "+err.Error())
			return
		}
		if balance == nil || rawAmount.Cmp(balance) >= 0 {
			writeHttpError(resp, http.StatusBadRequest, "insufficient TON balance; amount must leave room for network fees")
			return
		}

		task := core.ExternalWithdrawalTask{
			Currency:    core.TonSymbol,
			Amount:      core.NewCoins(rawAmount),
			Destination: mainAddress,
			Bounceable:  false,
			Comment:     "",
		}
		msg := core.BuildTonWithdrawalMessage(task)
		external, err := subwallet.BuildExternalMessageForMany(ctx, []*wallet.Message{msg})
		if err != nil {
			writeHttpError(resp, http.StatusInternalServerError, "build TON sweep: "+err.Error())
			return
		}
		messageHash = externalMessageHash(external)
		if err := sendExternalTransaction(ctx, h.blockchain, external); err != nil {
			writeConfirmationUnknown(resp, body.Currency, external, err)
			return
		}

	} else {
		jettonConfig, ok := config.Config.Jettons["USDT"]
		if !ok || jettonConfig.Master == nil {
			writeHttpError(resp, http.StatusInternalServerError, "USDT master contract is not configured")
			return
		}
		master := jettonConfig.Master
		log.Infof("[SWEEP] reading live USDT balance")
		jettonBalance, err := h.blockchain.GetJettonBalanceByOwner(ctx, proxy.Address(), master)
		if err != nil {
			writeHttpError(resp, http.StatusInternalServerError, "read source USDT balance: "+err.Error())
			return
		}
		if jettonBalance == nil || rawAmount.Cmp(jettonBalance) > 0 {
			writeHttpError(resp, http.StatusBadRequest, "requested USDT amount exceeds live source balance")
			return
		}

		hotTONBalance, _, err := h.blockchain.GetAccountCurrentState(ctx, h.tonHotWallet.Address())
		if err != nil {
			writeHttpError(resp, http.StatusInternalServerError, "read hot-wallet TON balance: "+err.Error())
			return
		}
		if hotTONBalance == nil || hotTONBalance.Cmp(config.JettonTransferTonAmount.Nano()) <= 0 {
			writeHttpError(resp, http.StatusBadRequest, "hot wallet lacks TON for the USDT proxy transfer and network fees")
			return
		}

		jettonWallet, err := h.blockchain.GetJettonWalletAddress(ctx, proxy.Address(), master)
		if err != nil || jettonWallet == nil {
			writeHttpError(resp, http.StatusInternalServerError, "derive source USDT wallet: "+fmt.Sprint(err))
			return
		}
		jettonWalletAddress = jettonWallet.String()
		msg := core.BuildJettonProxyWithdrawalMessage(
			*proxy,
			jettonWallet,
			h.tonHotWallet.Address(),
			tlb.FromNanoTONU(0),
			rawAmount,
			"",
		)
		external, err := h.tonHotWallet.BuildExternalMessageForMany(ctx, []*wallet.Message{msg})
		if err != nil {
			writeHttpError(resp, http.StatusInternalServerError, "build USDT sweep: "+err.Error())
			return
		}
		log.Infof("[SWEEP] USDT broadcast starting source=%s amount=%s", body.SourceAddress, strings.TrimSpace(string(body.Amount)))
		messageHash = externalMessageHash(external)
		if err := sendExternalTransaction(ctx, h.blockchain, external); err != nil {
			log.Errorf("[SWEEP] USDT broadcast result uncertain source=%s error=%v", body.SourceAddress, err)
			writeConfirmationUnknown(resp, body.Currency, external, err)
			return
		}
		log.Infof("[SWEEP] USDT broadcast accepted source=%s amount=%s", body.SourceAddress, strings.TrimSpace(string(body.Amount)))
		confirmationStatus = "broadcast"
		responseNote = "Broadcast accepted by the Lite Server; on-chain inclusion is not yet verified."

	}

	log.Infof("[SWEEP] completed currency=%s status=%s source=%s", body.Currency, confirmationStatus, body.SourceAddress)
	resp.Header().Set("Content-Type", "application/json")
	resp.WriteHeader(http.StatusOK)
	response := map[string]interface{}{
		"success":             true,
		"currency":            body.Currency,
		"source_address":      body.SourceAddress,
		"destination_address": h.hotWalletAddress.String(),
		"amount":              strings.TrimSpace(string(body.Amount)),
		"submitted":           true,
		"confirmation_status": confirmationStatus,
		"message_hash":        messageHash,
		"note":                responseNote,
	}
	if body.Currency == "USDT" {
		response["jetton_wallet_address"] = jettonWalletAddress
	}
	_ = json.NewEncoder(resp).Encode(response)
}

type storage interface {
	GetLastSubwalletID(ctx context.Context) (uint32, error)
	GetTonWalletByAddress(ctx context.Context, address core.Address) (*core.WalletData, bool, error)
	SaveTonWallet(ctx context.Context, walletData core.WalletData) error
	GetTonDepositWallet(ctx context.Context, userID string) (*core.WalletData, bool, error)
	GetJettonDepositWallet(ctx context.Context, userID string, currency string) (*core.WalletData, bool, error)
	GetJettonWallet(ctx context.Context, address core.Address) (*core.WalletData, bool, error)
	GetJettonOwnerByAddress(ctx context.Context, ownerAddress core.Address) (*core.WalletData, bool, error)
	GetJettonWalletByOwnerAddress(ctx context.Context, ownerAddress core.Address, currency string) (*core.WalletData, bool, error)
	SaveJettonWallet(ctx context.Context, ownerAddress core.Address, walletData core.WalletData, notSaveOwner bool) error
	GetTonWalletsAddresses(ctx context.Context, userID string, types []core.WalletType) ([]core.Address, error)
	GetJettonOwnersAddresses(ctx context.Context, userID string, types []core.WalletType) ([]core.OwnerWallet, error)
	SaveWithdrawalRequest(ctx context.Context, w core.WithdrawalRequest) (int64, error)
	IsWithdrawalRequestUnique(ctx context.Context, w core.WithdrawalRequest) (bool, error)
	IsActualBlockData(ctx context.Context) (bool, int64, error)
	GetExternalWithdrawalStatus(ctx context.Context, id int64) (core.WithdrawalData, error)
	GetWalletType(address core.Address) (core.WalletType, bool)
	GetIncome(ctx context.Context, userID string, isDepositSide bool) ([]core.TotalIncome, error)
	SaveServiceWithdrawalRequest(ctx context.Context, w core.ServiceWithdrawalRequest) (uuid.UUID, error)
	GetIncomeHistory(ctx context.Context, userID string, currency string, limit int, offset int, ascOrder bool) ([]core.ExternalIncome, error)
	GetOwner(address core.Address) *core.Address
	GetIncomeByTx(ctx context.Context, txHash []byte) (*core.ExternalIncome, string, error)
	GetTotalWithdrawalAmounts(ctx context.Context, currency string) (*core.TotalWithdrawalsAmount, error)
}

type blockchain interface {
	GenerateSubWallet(seed string, shard byte, startSubWalletID uint32) (*wallet.Wallet, uint32, error)
	GenerateDepositJettonWalletForProxy(
		ctx context.Context,
		shard byte,
		proxyOwner, jettonMaster *address.Address,
		startSubWalletID uint32,
	) (
		proxy *core.JettonProxy,
		addr *address.Address,
		err error,
	)
	GenerateDefaultWallet(seed string, isHighload bool) (*wallet.Wallet, byte, uint32, error)
	GetAccountCurrentState(ctx context.Context, address *address.Address) (*big.Int, tlb.AccountStatus, error)
	GetJettonWalletAddress(ctx context.Context, ownerWallet *address.Address, jettonMaster *address.Address) (*address.Address, error)
	GetJettonBalanceByOwner(ctx context.Context, owner *address.Address, jettonMaster *address.Address) (*big.Int, error)
	DnsResolveSmc(ctx context.Context, domainName string) (*address.Address, error)
	WaitSweepTransaction(ctx context.Context, msg *tlb.ExternalMessage) (*tlb.Transaction, error)
	SendExternalMessage(ctx context.Context, msg *tlb.ExternalMessage) error
	CurrentMasterchainInfo(ctx context.Context) (*ton.BlockIDExt, error)
	GetAccount(ctx context.Context, block *ton.BlockIDExt, addr *address.Address) (*tlb.Account, error)
	RunGetMethod(ctx context.Context, block *ton.BlockIDExt, addr *address.Address, method string, params ...any) (*ton.ExecutionResult, error)
}
