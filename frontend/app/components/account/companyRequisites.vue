<script setup lang="ts">
import type { CompanyRequisitesModel } from '~/utils/requisites'

/**
 * Who the invoice is made out to — one set of fields for the account
 * settings, checkout, the invoice panel and the admin user page.
 *
 * Two fields, and that is deliberate (owner, 2026-12-05): the legal address,
 * the account number, the bank and its БИК were asked here and «не нужны в
 * принципе» — the УНП identifies the payer, the tax registry gives us the
 * address, and the payer's bank details belong to the payer's own payment
 * order, not to our invoice. Our *own* requisites (`/admin/settings`) still
 * carry all of it: a счёт without the seller's account number cannot be paid.
 */
const model = defineModel<CompanyRequisitesModel>({ required: true })

const props = withDefaults(
  defineProps<{
    /** Prefix for input ids, so two instances on a page don't collide. */
    idPrefix?: string
    /** УНП is mandatory when paying by invoice. */
    requireTaxId?: boolean
  }>(),
  { idPrefix: 'req', requireTaxId: false }
)

const id = (name: string) => `${props.idPrefix}-${name}`

/**
 * The tax registry fills the organisation's name from the УНП
 * (`useUnpLookup`). Only a blank field — or what the registry itself filled a
 * moment ago — is overwritten, so a name typed by hand is kept. The address
 * comes from the same answer, but nobody is asked for it: the order takes it
 * from the registry on the server (`orders/order-payer.ts`).
 */
const unp = computed(() => model.value.taxId)
const { state: unpState, problem: unpProblem, hint: unpHint } = useUnpLookup(unp)
let filledFromRegistry = ''
watch(unpState, (current) => {
  if (current.status !== 'found' || !current.payer.active) return
  const name = current.payer.shortName
  if (!name) return
  const now = model.value.companyName.trim()
  if (!now || now === filledFromRegistry) {
    model.value.companyName = name
    filledFromRegistry = name
  }
})

const taxIdError = computed(() =>
  model.value.taxId.trim().length >= 9 && !isValidUnp(model.value.taxId)
    ? 'Контрольная цифра УНП не сходится — проверьте номер'
    : ''
)
</script>

<template>
  <div class="requisites">
    <div class="grid">
      <UiField
        label="УНП"
        :required="requireTaxId"
        :for="id('tax')"
        :error="taxIdError || unpProblem"
        :hint="unpHint || 'Название подставим из реестра МНС'"
      >
        <UiInput :id="id('tax')" v-model="model.taxId" placeholder="123456789" inputmode="numeric" />
      </UiField>

      <UiField label="Название организации или ИП" required :for="id('company')">
        <UiInput :id="id('company')" v-model="model.companyName" placeholder="ООО «Ромашка»" autocomplete="organization" />
      </UiField>
    </div>
  </div>
</template>

<style scoped lang="scss">
.requisites {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: var(--space-4);
}
</style>
