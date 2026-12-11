/** Transaction rules shared by a future authenticated API and its tests.
 * Money is integer minor units. This module does not move funds or persist data.
 * Database adapters must lock the listing/auction and enforce idempotency.
 */
export const SELLER_FEE_BPS = 1300;
export class RuleError extends Error { constructor(code) { super(code); this.code=code; } }
function requireRule(condition, code) { if (!condition) throw new RuleError(code); }
function minor(value) { requireRule(Number.isSafeInteger(value) && value>=0,'INVALID_MONEY'); }
export function sellerFee(totalMinor, minimumMinor) {
  minor(totalMinor); minor(minimumMinor);
  requireRule(totalMinor>=minimumMinor,'PRICE_BELOW_MINIMUM');
  return Math.max(minimumMinor, Math.round(totalMinor * SELLER_FEE_BPS / 10000));
}
export function quote({totalMinor,minimumMinor,currency,taxMinor=0}) {
  minor(taxMinor); requireRule(/^[A-Z]{3}$/.test(currency),'INVALID_CURRENCY');
  const feeMinor=sellerFee(totalMinor,minimumMinor);
  return {currency,ticketMinor:totalMinor,buyerFeeMinor:0,taxMinor,buyerTotalMinor:totalMinor+taxMinor,sellerFeeMinor:feeMinor,sellerPayoutMinor:totalMinor-feeMinor};
}
export function assertMarket({market,buyerCountry,sellerCountry,venueCountry,currency}) {
  requireRule(market?.enabled===true,'MARKET_DISABLED');
  for(const [set,value] of [[market.buyerCountries,buyerCountry],[market.sellerCountries,sellerCountry],[market.venueCountries,venueCountry],[market.currencies,currency]])requireRule(Array.isArray(set)&&set.includes(value),'MARKET_INELIGIBLE');
  requireRule(market.legalApproved && market.providerApproved && market.taxConfigured && market.refundPolicyApproved,'MARKET_NOT_APPROVED');
}
export function placeBid({auction,bidderId,amountMinor,now,paymentEligible}) {
  minor(amountMinor);
  requireRule(Number.isFinite(now),'INVALID_TIME');
  requireRule(auction.status==='OPEN' && now<auction.endsAt,'AUCTION_CLOSED');
  requireRule(bidderId && bidderId!==auction.sellerId,'SELF_BID');
  requireRule(paymentEligible===true,'PAYMENT_REQUIRED');
  requireRule(Number.isSafeInteger(auction.incrementMinor)&&auction.incrementMinor>0,'INVALID_INCREMENT');
  requireRule(amountMinor>=auction.currentMinor+auction.incrementMinor,'BID_TOO_LOW');
  const proposedEnd=auction.endsAt-now<=120000?auction.endsAt+120000:auction.endsAt;
  requireRule(proposedEnd<=auction.deliveryCutoff,'DELIVERY_WINDOW_CLOSED');
  return {...auction,currentMinor:amountMinor,highBidderId:bidderId,endsAt:proposedEnd,version:auction.version+1};
}
export function closeAuction({auction,now}) {
  requireRule(auction.status==='OPEN'&&now>=auction.endsAt,'NOT_READY_TO_CLOSE');
  const sold=!!auction.highBidderId && auction.currentMinor>=(auction.reserveMinor??0);
  return {...auction,status:sold?'PAYMENT_PENDING':'UNSOLD',version:auction.version+1};
}
export function acceptOffer({offer,listing,buyerId,now}) {
  requireRule(offer.buyerId===buyerId,'NOT_OFFER_BUYER');
  requireRule(offer.status==='COUNTERED' && now<offer.expiresAt,'OFFER_NOT_ACCEPTABLE');
  requireRule(listing.status==='ACTIVE' && offer.listingId===listing.id,'INVENTORY_UNAVAILABLE');
  requireRule(buyerId!==listing.sellerId,'SELF_PURCHASE');
  requireRule(offer.currency===listing.currency,'CURRENCY_MISMATCH');
  minor(offer.counterMinor);
  return {listing:{...listing,status:'RESERVED'},offer:{...offer,status:'ACCEPTED'},totalMinor:offer.counterMinor};
}
const transitions={
  PAYMENT_PENDING:['PAID','PAYMENT_FAILED','CANCELED'],
  PAID:['TRANSFER_PENDING','REFUND_PENDING','DISPUTED'],
  TRANSFER_PENDING:['TRANSFER_INITIATED','DISPUTED','REFUND_PENDING'],
  TRANSFER_INITIATED:['RECEIVED','DISPUTED','REFUND_PENDING'],
  RECEIVED:['PAYOUT_ELIGIBLE','DISPUTED','REFUND_PENDING'],
  PAYOUT_ELIGIBLE:['PAYOUT_PENDING','DISPUTED','REFUND_PENDING'],
  PAYOUT_PENDING:['PAID_OUT','PAYOUT_FAILED'],
  PAYOUT_FAILED:['PAYOUT_PENDING','DISPUTED'],
  DISPUTED:['TRANSFER_PENDING','REFUND_PENDING','PAYOUT_ELIGIBLE'],
  REFUND_PENDING:['REFUNDED','REFUND_FAILED'],
  REFUND_FAILED:['REFUND_PENDING'],
  PAID_OUT:[],REFUNDED:[],CANCELED:[],PAYMENT_FAILED:[]
};
export function transitionOrder(order,next) {
  requireRule(transitions[order.status]?.includes(next),'INVALID_ORDER_TRANSITION');
  return {...order,status:next,version:order.version+1};
}
export function canReleasePayout({order,deliveryConfirmed,disputeOpen,providerEligible,now}) {
  return order.status==='RECEIVED' && deliveryConfirmed===true && disputeOpen===false && providerEligible===true && Number.isFinite(order.releaseAfter) && now>=order.releaseAfter;
}
