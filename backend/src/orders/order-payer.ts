import { BadRequestException } from '@nestjs/common';
import { CustomerType, PaymentMethod } from '@prisma/client';
import { normalizeUnp } from '../common/utils/requisites';

/**
 * The payer fields of `POST /orders`, as typed at checkout. The bank ones are
 * still accepted by the DTO (an open tab of the previous build) and
 * deliberately not read here — see `resolvePayer`.
 */
export type PayerInput = {
  paymentMethod: PaymentMethod;
  payerName?: string;
  payerTaxId?: string;
  payerAddress?: string;
};

/** The ordering account's requisites, when the order came from one. */
export type PayerAccount = {
  customerType: CustomerType;
  companyName: string | null;
  taxId: string | null;
  legalAddress: string | null;
};

export type OrderPayer = {
  payerType: CustomerType | null;
  payerName: string | null;
  payerTaxId: string | null;
  payerAddress: string | null;
  payerAccount: string | null;
  payerBankName: string | null;
  payerBankBic: string | null;
};

const NO_PAYER: OrderPayer = {
  payerType: null,
  payerName: null,
  payerTaxId: null,
  payerAddress: null,
  payerAccount: null,
  payerBankName: null,
  payerBankBic: null,
};

const text = (value: string | null | undefined) => value?.trim() || null;

/**
 * Who the invoice is made out to, frozen into the order.
 *
 * What was typed at checkout wins field by field; a company account fills in
 * whatever the form left out (an older client, or a field not shown), so an
 * order from a company always carries its requisites even if the profile
 * changes later. A private buyer's order carries none. Paying by invoice
 * without an organisation and its УНП is refused: there is nobody to bill.
 *
 * **The payer's bank account, bank and БИК are not collected any more**
 * (owner, 2026-12-05: «не нужны в принципе»). An invoice is made out to a
 * УНП; the payer's own bank details belong to the payment order they send to
 * their bank, not to our счёт. The columns stay for the orders that already
 * carry them, and `withRegistryAddress` fills the address nobody types now.
 * Pure — tested without a database.
 */
export function resolvePayer(
  dto: PayerInput,
  account?: PayerAccount | null,
): OrderPayer {
  const company =
    account?.customerType === CustomerType.COMPANY ? account : null;
  const name = text(dto.payerName) ?? text(company?.companyName);

  if (!name) {
    if (dto.paymentMethod === PaymentMethod.INVOICE) {
      throw new BadRequestException(
        'Для оплаты по счёту укажите организацию и её УНП',
      );
    }
    return NO_PAYER;
  }

  const pick = (typed?: string, stored?: string | null) =>
    text(typed) ?? text(stored);
  const taxId = pick(dto.payerTaxId, company?.taxId);
  if (!taxId && dto.paymentMethod === PaymentMethod.INVOICE) {
    throw new BadRequestException(
      'Для оплаты по счёту укажите УНП организации',
    );
  }
  return {
    payerType: CustomerType.COMPANY,
    payerName: name,
    payerTaxId: taxId ? normalizeUnp(taxId) : null,
    payerAddress: pick(dto.payerAddress, company?.legalAddress),
    payerAccount: null,
    payerBankName: null,
    payerBankBic: null,
  };
}

/**
 * The payer's legal address from the tax registry, for an order that carries
 * none — the form stopped asking for it (owner, 2026-12-05) and the registry
 * answer is already in hand: `POST /orders` checks every УНП against it, so
 * this costs no extra request. What was typed or stored still wins.
 */
export function withRegistryAddress(
  payer: OrderPayer,
  address: string | null | undefined,
): OrderPayer {
  if (payer.payerAddress || !text(address)) return payer;
  return { ...payer, payerAddress: text(address) };
}
