<script setup lang="ts">
import { isValidUnp } from '~/utils/requisites'
/**
 * «Скачать КП» на карточке: снабженцу нужен документ на согласование, а не
 * корзина. Организация и контакт — по желанию, КП отдаём и без них.
 */
const props = defineProps<{ productId: string, quantity: number }>()

const open = ref(false)
const loading = ref(false)
const error = ref('')
const form = reactive({ companyName: '', taxId: '', contact: '' })
const { user, errorMessage } = useAuth()
const { downloadQuote } = useB2b()
const toast = useAppToast()

function start() {
  error.value = ''
  form.companyName ||= user.value?.companyName || ''
  form.taxId ||= user.value?.taxId || ''
  form.contact ||= user.value?.email || user.value?.phone || ''
  open.value = true
}

async function download() {
  error.value = ''
  const contact = parseContact(form.contact)
  if (form.taxId.trim() && !isValidUnp(form.taxId)) error.value = 'Проверьте УНП: в нём девять знаков'
  else if (form.contact.trim() && !contact) error.value = 'Проверьте телефон или e-mail'
  if (error.value) return
  loading.value = true
  try {
    await downloadQuote([{ productId: props.productId, quantity: props.quantity }], {
      companyName: form.companyName.trim() || undefined,
      taxId: form.taxId.trim() || undefined,
      ...contact,
    })
    open.value = false
    toast.success('Коммерческое предложение скачано')
  } catch (err) {
    error.value = errorMessage(err, 'Не удалось сформировать предложение')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <span>
    <button type="button" class="quote" @click="start">
      <UiIcon name="download" :stroke-width="1.8" /> Скачать КП
    </button>
    <UiModal v-model:open="open" title="Коммерческое предложение" size="sm">
      <form class="quote-form ym-hide-content ym-disable-keys" novalidate @submit.prevent="download">
        <p>PDF с ценой на {{ quantity }} {{ quantity === 1 ? 'единицу' : 'ед.' }} товара. Поля можно не заполнять.</p>
        <UiAlert v-if="error" tone="danger">{{ error }}</UiAlert>
        <UiField label="Организация" hint="Впишем в КП" for="quote-company">
          <UiInput id="quote-company" v-model="form.companyName" autocomplete="organization" />
        </UiField>
        <UiField label="УНП" for="quote-unp">
          <UiInput id="quote-unp" v-model="form.taxId" inputmode="numeric" />
        </UiField>
        <UiField label="Телефон или e-mail" hint="Если нужен ответ менеджера" for="quote-contact">
          <UiInput id="quote-contact" v-model="form.contact" />
        </UiField>
        <p>Оставляя контакт, вы соглашаетесь с <NuxtLink to="/privacy" target="_blank">Политикой</NuxtLink> обработки данных.</p>
      </form>
      <template #footer>
        <UiButton variant="ghost" @click="open = false">Отмена</UiButton>
        <UiButton :loading="loading" @click="download">Скачать PDF</UiButton>
      </template>
    </UiModal>
  </span>
</template>

<style scoped>
.quote {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--text-muted);
  font-size: var(--text-sm);
  font-weight: 600;
  transition: color var(--duration-fast) var(--ease-out);
}

.quote:hover {
  color: var(--brand);
}

.quote svg {
  width: 18px;
  height: 18px;
}

.quote-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.quote-form p {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
}
</style>
