<script setup lang="ts">
import type { Mailbox } from '~/types/mail'

/** Ящик: новый (`mailbox` не передан) или имя, подпись и пароль имеющегося. */
const props = defineProps<{ mailbox?: Mailbox }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [mailbox: Mailbox | null] }>()

const { adminFetch } = useAdminApi()
const { run, busy } = useAdminAction()

const address = ref(props.mailbox?.address ?? '')
const name = ref(props.mailbox?.name ?? '')
const signature = ref(props.mailbox?.signature ?? '')
const password = ref('')
const confirming = ref(false)

const done = (mailbox: Mailbox | null) => {
  open.value = false
  emit('saved', mailbox)
}

const save = () => run(
  () => props.mailbox
    ? adminFetch<Mailbox>(`/mail/boxes/${props.mailbox.id}`, {
        method: 'PATCH',
        body: { name: name.value, signature: signature.value, password: password.value || undefined },
      })
    : adminFetch<Mailbox>('/mail/boxes', {
        method: 'POST',
        body: { address: address.value, password: password.value, name: name.value },
      }),
  { key: 'save', error: 'Ящик не подключился', success: props.mailbox ? 'Сохранено' : 'Ящик подключён', after: done },
)
const remove = () => run(
  () => adminFetch(`/mail/boxes/${props.mailbox?.id}`, { method: 'DELETE' }),
  { key: 'remove', error: 'Не получилось', success: 'Ящик убран', after: () => done(null) },
)
</script>

<template>
  <UiModal v-model:open="open" :title="mailbox ? mailbox.address : 'Подключить ящик'">
    <form id="mail-settings" class="admin-form" @submit.prevent="save">
      <UiField v-if="!mailbox" label="Адрес" hint="Ящик на почте хостера, например admin@gost.by" for="box-address">
        <UiInput id="box-address" v-model="address" type="email" autocomplete="off" />
      </UiField>
      <UiField v-if="!mailbox?.isSite" :label="mailbox ? 'Новый пароль' : 'Пароль ящика'" hint="Хранится зашифрованным" for="box-password">
        <UiInput id="box-password" v-model="password" type="password" autocomplete="new-password" />
      </UiField>
      <UiField label="Имя отправителя" hint="Его увидит получатель; пусто — gost.by" for="box-name">
        <UiInput id="box-name" v-model="name" maxlength="100" />
      </UiField>
      <UiField v-if="mailbox" label="Подпись" for="box-signature">
        <UiTextarea id="box-signature" v-model="signature" :rows="5" :maxlength="2000" />
      </UiField>
    </form>
    <template #footer>
      <UiButton v-if="mailbox && !mailbox.isSite" variant="ghost" @click="confirming = true">Убрать ящик</UiButton>
      <UiButton type="submit" form="mail-settings" :loading="busy === 'save'">{{ mailbox ? 'Сохранить' : 'Подключить' }}</UiButton>
    </template>
    <UiConfirm v-model:open="confirming" title="Убрать ящик из админки?" confirm-label="Убрать" :busy="busy === 'remove'" @confirm="remove">
      Письма останутся у хостера. Черновики и отложенные письма этого ящика удалятся.
    </UiConfirm>
  </UiModal>
</template>
