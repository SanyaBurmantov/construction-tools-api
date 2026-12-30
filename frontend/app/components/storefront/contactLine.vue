<script setup lang="ts">
import { company } from '~/data/company'
import { mailLink } from '~/utils/manager-message'

/** Телефон и почта текстом: за рабочим компьютером Viber часто нет. */
defineProps<{ text: string, subject: string }>()
</script>

<template>
  <p class="contact-line">
    <a :href="company.phoneHref">{{ company.phone }}</a>
    <a :href="mailLink(text, company.emailHref, subject)">{{ company.email }}</a>
  </p>
</template>

<style scoped>
.contact-line {
  display: flex;
  flex-wrap: wrap;
  margin: 0;
  font-size: var(--text-sm);
  font-weight: 600;
  gap: var(--space-1) var(--space-4);
}
</style>
