<script setup lang="ts">
import { reachGoal } from '~/utils/metrika'
/**
 * «Уточнить наличие / подобрать аналог». A purchaser with a list to fill
 * often needs a replacement for what is out of stock, or a firm date — a
 * question to a manager, not a cart. Goes to `POST /leads` (Telegram + mail).
 */
const props = defineProps<{
  productId?: string
  productName?: string
  inStock?: boolean
  quantity?: number
  /** Готовый список вместо товара: корзина, избранное, заявка списком. */
  list?: string
  /** A full button instead of the quiet text link (the «нет в наличии» page). */
  prominent?: boolean
}>()

/** Как `QuestionDto.message` на бэкенде. */
const MAX_MESSAGE = 60000

const open = ref(false)
const toast = useAppToast()
const { user, authFetch, errorMessage } = useAuth()

const form = reactive({ contact: '', companyName: '', message: '', website: '' })
const consent = ref(false)
const sending = ref(false)
const error = ref('')

/** Вопрос, написанный самим человеком, заготовкой не затираем. */
const edited = ref(false)

function start() {
  error.value = ''
  form.contact ||= user.value?.phone || user.value?.email || ''
  form.companyName ||= user.value?.companyName || ''
  // Количество берём с карточки. Список прикладывается сам, поле — для примечания.
  if (!props.list && !edited.value) form.message = props.inStock
    ? `Нужно ${props.quantity ?? 1} ${packUnit(props.productName ?? '')} Подтвердите цену, наличие и срок.`
    : 'Когда будет в наличии? Если долго — подберите, пожалуйста, аналог.'
  open.value = true
}

async function send() {
  error.value = ''
  const contact = parseContact(form.contact)
  if (!contact) error.value = 'Укажите телефон или e-mail — куда ответить'
  else if (!props.list && form.message.trim().length < 2) error.value = 'Напишите вопрос'
  else if (!consent.value) error.value = 'Дайте согласие на обработку персональных данных'
  // Обрезать молча нельзя: менеджер посчитал бы не всю заявку.
  const message = [form.message.trim(), props.list].filter(Boolean).join('\n\n')
  if (!error.value && message.length > MAX_MESSAGE)
    error.value = 'Список слишком длинный для одной заявки. Разделите его на две или пришлите файлом в мессенджер.'
  if (error.value) return

  sending.value = true
  try {
    await authFetch('/leads', {
      method: 'POST',
      body: {
        productId: props.productId,
        ...contact,
        companyName: form.companyName.trim() || undefined,
        message,
        website: form.website || undefined,
        attribution: getAttribution(),
      },
    })
    reachGoal('lead')
    open.value = false
    edited.value = false
    toast.success(`${props.list ? 'Заявка отправлена' : 'Вопрос отправлен'} — менеджер ответит в рабочее время`)
  } catch (err) {
    error.value = errorMessage(err, 'Не удалось отправить. Позвоните нам — ответим сразу.')
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <span class="ask-manager">
  <UiButton v-if="list" block @click="start">Отправить заявку с сайта</UiButton>
  <UiButton v-else-if="prominent" size="lg" block @click="start">
    Узнать срок поставки или подобрать аналог
  </UiButton>
  <button v-else type="button" class="ask" @click="start">
    <UiIcon name="alert" :stroke-width="1.8" />
    {{ inStock ? 'Задать вопрос' : 'Подобрать аналог' }}
  </button>

  <UiModal v-model:open="open" :title="list ? 'Заявка менеджеру' : 'Вопрос менеджеру'">
    <!-- ym-*: Webvisor records neither the phone typed here nor its keys. -->
    <form class="ask-form ym-hide-content ym-disable-keys" novalidate @submit.prevent="send">
      <p class="about">{{ list ? 'Список приложим к заявке. Менеджер посчитает цены и сроки и ответит.' : productName }}</p>
      <UiAlert v-if="error" tone="danger">{{ error }}</UiAlert>
      <UiField :label="list ? 'Примечание' : 'Вопрос'" :required="!list" for="ask-message">
        <UiTextarea id="ask-message" v-model="form.message" :rows="3" :maxlength="2000" @input="edited = true" />
      </UiField>
      <UiField label="Телефон или e-mail" required for="ask-contact">
        <UiInput id="ask-contact" v-model="form.contact" />
      </UiField>
      <UiField v-if="list" label="Организация" for="ask-company">
        <UiInput id="ask-company" v-model="form.companyName" autocomplete="organization" />
      </UiField>
      <!-- Honeypot: off-screen, only a bot fills it. -->
      <input v-model="form.website" class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
      <UiCheckbox v-model="consent">
        Даю согласие на обработку персональных данных в соответствии с
        <NuxtLink to="/privacy" target="_blank">Политикой</NuxtLink>
      </UiCheckbox>
    </form>
    <template #footer>
      <UiButton variant="ghost" @click="open = false">Отмена</UiButton>
      <UiButton :loading="sending" @click="send">Отправить</UiButton>
    </template>
  </UiModal>
  </span>
</template>

<style scoped>
/* Same look as the page's «В избранное» / «Сравнить» links. */
.ask {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--text-muted);
  font-size: var(--text-sm);
  font-weight: 600;
  transition: color var(--duration-fast) var(--ease-out);
}

.ask:hover {
  color: var(--brand);
}

.ask svg {
  width: 18px;
  height: 18px;
}

.ask-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.about {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.hp {
  position: absolute;
  left: -9999px;
  width: 1px;
  height: 1px;
  opacity: 0;
}
</style>
