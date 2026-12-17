// Only numeric values enter markup. Use num() in native titles and input labels.
export const num = (n) => Number(n ?? 0).toLocaleString('en-US')
export const coin = '<i class="ft-coin" aria-hidden="true"></i>'
export const currency = (n) => coin + num(n)
