/** Amount in words the way Nepali bills write it (lakh / crore), e.g.
 *  125050.5 -> "Rupees One Lakh Twenty Five Thousand Fifty and Paisa Fifty Only". */
export function amountInWords(amount: number): string {
  const paisaTotal = Math.round(Math.abs(amount) * 100)
  const rupees = Math.floor(paisaTotal / 100)
  const paisa = paisaTotal % 100
  const r = rupees === 0 ? 'Zero' : nepaliWords(rupees)
  return `Rupees ${r}${paisa ? ` and Paisa ${upto99(paisa)}` : ''} Only`
}

const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

const upto99 = (n: number) => (n < 20 ? ones[n] : [tens[Math.floor(n / 10)], ones[n % 10]].filter(Boolean).join(' '))
const upto999 = (n: number) =>
  [n >= 100 ? `${ones[Math.floor(n / 100)]} Hundred` : '', n % 100 ? upto99(n % 100) : ''].filter(Boolean).join(' ')

function nepaliWords(n: number): string {
  const crore = Math.floor(n / 1e7); n %= 1e7
  const lakh = Math.floor(n / 1e5); n %= 1e5
  const thousand = Math.floor(n / 1e3); n %= 1e3
  return [
    crore ? `${nepaliWords(crore)} Crore` : '',
    lakh ? `${upto99(lakh)} Lakh` : '',
    thousand ? `${upto99(thousand)} Thousand` : '',
    n ? upto999(n) : '',
  ].filter(Boolean).join(' ')
}
