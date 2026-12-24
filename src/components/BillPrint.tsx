import { amountInWords } from '../lib/amountWords'
import { formatMoney } from '../lib/format'
import { bsDateString } from '../lib/nepaliDate'

/** Default heading of printed customer bills (changed on the Organization page). */
export const DEFAULT_BILL_TITLE = 'ESTIMATE'

export interface BillPrintOrg {
  name: string
  address?: string
  contactNumber?: string
  panNumber?: string
  billTitle?: string | null
  billFooter?: string | null
}

export interface BillPrintData {
  invoiceNumber?: string
  fiscalYear?: string
  billDate?: string // UTC
  customer?: string
  customerPan?: string
  customerAddress?: string
  paymentMode?: string
  payments?: { mode: string; amount: number }[]
  items: { itemName: string; quantity: number; price: number }[]
  subTotal: number
  discountAmount: number // includes loyaltyDiscount
  loyaltyDiscount?: number // points used, taken off after VAT
  taxAmount: number
  grandTotal: number
  terminal?: string
  isVoid?: boolean
}

const money = (n: number) => formatMoney(n).replace(/^Rs\.?\s*/, '')

/**
 * A customer bill laid out like an IRD bill (seller, heading, bill no. and fiscal year,
 * buyer, S.N. / particulars / qty / rate / amount, taxable amount, VAT, total, amount in
 * words, printed by). The heading is ESTIMATE unless the organization chose another.
 */
export function BillPrint({ org, bill, printedBy, copy }: { org: BillPrintOrg; bill: BillPrintData; printedBy?: string | null; copy?: number }) {
  const title = (org.billTitle || '').trim() || DEFAULT_BILL_TITLE
  const when = utcDate(bill.billDate)
  const points = bill.loyaltyDiscount ?? 0
  const discount = Math.max(0, bill.discountAmount - points)
  const taxable = Math.max(0, bill.subTotal - discount)
  const pay = bill.payments && bill.payments.length > 1
    ? bill.payments.map((p) => `${p.mode === 'Credit' ? 'Credit (owed)' : p.mode} ${money(p.amount)}`).join(' + ')
    : bill.paymentMode || '—'
  return (
    <div className="mx-auto max-w-[80mm] bg-white font-mono text-[11px] leading-snug text-black">
      <div className="text-center">
        <div className="text-sm font-bold">{org.name || 'Restaurant'}</div>
        {org.address && <div>{org.address}</div>}
        {org.contactNumber && <div>Phone: {org.contactNumber}</div>}
        {org.panNumber && <div>PAN/VAT No: {org.panNumber}</div>}
        <div className="mt-2 text-sm font-bold tracking-wide">{title.toUpperCase()}</div>
        {copy ? <div>COPY OF ORIGINAL - {copy}</div> : null}
        {bill.isVoid && <div className="font-bold">*** VOID ***</div>}
      </div>
      <Hr />
      <Pair l={`Bill No: ${bill.invoiceNumber || '—'}`} r={when ? `Time: ${when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''} />
      {when && <div>Date: {bsDateString(when) ? `${bsDateString(when)} BS (${ad(when)} AD)` : ad(when)}</div>}
      {bill.fiscalYear && <div>Fiscal Year: {bill.fiscalYear}</div>}
      <div>Buyer's Name: {bill.customer || 'Cash'}</div>
      {bill.customerAddress && <div>Address: {bill.customerAddress}</div>}
      {bill.customerPan && <div>Buyer's PAN: {bill.customerPan}</div>}
      <div>Payment: {pay}</div>
      <Hr />
      <table className="w-full border-collapse">
        <thead>
          <tr className="font-bold">
            <td className="w-6">SN</td><td>Particulars</td><td className="text-right">Qty</td>
            <td className="text-right">Rate</td><td className="text-right">Amount</td>
          </tr>
        </thead>
        <tbody>
          {bill.items.map((i, idx) => (
            <tr key={idx} className="align-top">
              <td>{idx + 1}</td><td className="pr-1">{i.itemName}</td><td className="text-right">{i.quantity}</td>
              <td className="text-right">{money(i.price)}</td><td className="text-right">{money(i.price * i.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Hr />
      <Pair l="Sub Total" r={money(bill.subTotal)} />
      {discount > 0.004 && <Pair l="Discount" r={`-${money(discount)}`} />}
      <Pair l="Taxable Amount" r={money(taxable)} />
      <Pair l="VAT 13%" r={money(bill.taxAmount)} />
      {points > 0.004 && <Pair l="Loyalty points" r={`-${money(points)}`} />}
      <Hr double />
      <Pair l="Grand Total" r={money(bill.grandTotal)} bold />
      <Hr double />
      <div>In words: {amountInWords(bill.grandTotal)}</div>
      <Hr />
      {(printedBy || bill.terminal) && <div>Cashier: {[printedBy, bill.terminal].filter(Boolean).join(' / ')}</div>}
      <div>Printed: {new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</div>
      <div className="mt-2 whitespace-pre-line text-center">{(org.billFooter || '').trim() || 'Thank you! Please visit again.'}</div>
    </div>
  )
}

/** Server times are UTC without a zone mark. */
function utcDate(v?: string): Date | null {
  if (!v) return null
  const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(v) ? v : v + 'Z')
  return Number.isNaN(d.getTime()) ? null : d
}

const ad = (d: Date) => `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`

function Pair({ l, r, bold }: { l: string; r: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${bold ? 'text-sm font-bold' : ''}`}>
      <span>{l}</span><span className="text-right">{r}</span>
    </div>
  )
}

const Hr = ({ double }: { double?: boolean }) => <div className={`my-1 border-t border-black ${double ? 'border-double border-t-4' : 'border-dashed'}`} />
