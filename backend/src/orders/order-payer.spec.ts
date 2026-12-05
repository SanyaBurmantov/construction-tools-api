import { BadRequestException } from '@nestjs/common';
import {
  resolvePayer,
  withRegistryAddress,
  type PayerAccount,
} from './order-payer';

const companyAccount: PayerAccount = {
  customerType: 'COMPANY',
  companyName: 'ООО «Ромашка»',
  taxId: '391807521',
  legalAddress: 'г. Витебск, ул. Ленина, 1',
};

describe('resolvePayer', () => {
  it('takes the requisites from a company account when the form sent none', () => {
    expect(resolvePayer({ paymentMethod: 'INVOICE' }, companyAccount)).toEqual({
      payerType: 'COMPANY',
      payerName: 'ООО «Ромашка»',
      payerTaxId: '391807521',
      payerAddress: 'г. Витебск, ул. Ленина, 1',
      // Not collected any more (owner, 2026-12-05).
      payerAccount: null,
      payerBankName: null,
      payerBankBic: null,
    });
  });

  it('lets what was typed at checkout win field by field, normalized', () => {
    const payer = resolvePayer(
      {
        paymentMethod: 'INVOICE',
        payerName: 'ОАО «Другое»',
        payerTaxId: '100 325 912',
        payerAddress: 'г. Минск, ул. Мира, 2',
      },
      companyAccount,
    );
    expect(payer.payerName).toBe('ОАО «Другое»');
    expect(payer.payerTaxId).toBe('100325912');
    expect(payer.payerAddress).toBe('г. Минск, ул. Мира, 2');
  });

  it('never carries the payer’s bank details', () => {
    // The form stopped asking, and an old tab's values are ignored rather
    // than stored (owner, 2026-12-05: «не нужны в принципе»).
    const payer = resolvePayer(
      {
        paymentMethod: 'INVOICE',
        payerName: 'ООО «Ромашка»',
        payerTaxId: '391807521',
        ...({
          payerAccount: 'BY32ALFA30122000000000000000',
          payerBankName: 'Альфа-Банк',
          payerBankBic: 'ALFABY2X',
        } as Record<string, string>),
      },
      companyAccount,
    );
    expect(payer.payerAccount).toBeNull();
    expect(payer.payerBankName).toBeNull();
    expect(payer.payerBankBic).toBeNull();
  });

  describe('withRegistryAddress', () => {
    const payer = resolvePayer({
      paymentMethod: 'INVOICE',
      payerName: 'ИП Петров',
      payerTaxId: '391807521',
    });

    it('fills the address nobody is asked for from the registry', () => {
      expect(
        withRegistryAddress(payer, 'г. Витебск, ул. Ленина, 1').payerAddress,
      ).toBe('г. Витебск, ул. Ленина, 1');
    });

    it('keeps an address the order already carries', () => {
      const typed = { ...payer, payerAddress: 'г. Минск, ул. Мира, 2' };
      expect(withRegistryAddress(typed, 'г. Витебск').payerAddress).toBe(
        'г. Минск, ул. Мира, 2',
      );
    });

    it('leaves it empty when the registry says nothing', () => {
      expect(withRegistryAddress(payer, null).payerAddress).toBeNull();
      expect(withRegistryAddress(payer, '  ').payerAddress).toBeNull();
    });
  });

  it('records a guest company that typed its requisites', () => {
    const payer = resolvePayer({
      paymentMethod: 'INVOICE',
      payerName: 'ИП Петров',
      payerTaxId: '391807521',
    });
    expect(payer.payerType).toBe('COMPANY');
    expect(payer.payerAddress).toBeNull();
  });

  it('records no payer for a private buyer', () => {
    const payer = resolvePayer(
      { paymentMethod: 'CASH' },
      { ...companyAccount, customerType: 'INDIVIDUAL', companyName: null },
    );
    expect(payer.payerType).toBeNull();
    expect(payer.payerName).toBeNull();
  });

  it('refuses an invoice with nobody to bill', () => {
    expect(() => resolvePayer({ paymentMethod: 'INVOICE' })).toThrow(
      BadRequestException,
    );
    expect(() =>
      resolvePayer({ paymentMethod: 'INVOICE', payerName: 'ООО «Ромашка»' }),
    ).toThrow(/УНП/);
  });

  it('does not require a УНП when the company pays in cash', () => {
    const payer = resolvePayer({
      paymentMethod: 'CASH',
      payerName: 'ООО «Ромашка»',
    });
    expect(payer.payerName).toBe('ООО «Ромашка»');
    expect(payer.payerTaxId).toBeNull();
  });
});
