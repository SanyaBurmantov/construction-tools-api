<script setup lang="ts">
import type { Inline } from '~/utils/article-markup'

/** Text, bold and links of one article line — Vue nodes, never `v-html`. */
defineProps<{ parts: Inline[] }>()
</script>

<template>
  <template v-for="(part, index) in parts" :key="index">
    <strong v-if="part.t === 'b'">{{ part.v }}</strong>
    <a v-else-if="part.t === 'link' && part.external" :href="part.href" target="_blank" rel="noopener nofollow">{{ part.v }}</a>
    <NuxtLink v-else-if="part.t === 'link'" :to="part.href">{{ part.v }}</NuxtLink>
    <template v-else>{{ part.v }}</template>
  </template>
</template>
