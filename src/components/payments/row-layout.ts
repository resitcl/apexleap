/**
 * Una fila de pago. En el computador es una tabla normal; en celular ocupa dos líneas: qué es y el monto
 * arriba, el estado y la acción abajo.
 */
export const PAYMENT_ROW = 'max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-2 max-md:pt-2.5 max-md:pr-2 max-md:pb-1 max-md:pl-5'
export const PAYMENT_WHAT = 'max-md:min-w-0 max-md:flex-1 max-md:basis-3/5 max-md:p-0 md:max-w-72 md:pl-6'
export const PAYMENT_DETAIL = 'max-md:order-1 max-md:min-w-0 max-md:flex-1 max-md:basis-1/3 max-md:p-0'
export const PAYMENT_AMOUNT = 'text-right font-medium tabular-nums max-md:self-start max-md:py-0 max-md:pr-2 max-md:pl-0'
export const PAYMENT_ACTION = 'text-right max-md:order-2 max-md:p-0 max-md:[&_[data-slot=button]]:px-2.5 md:w-px md:py-1 md:pr-3 md:pl-0'
