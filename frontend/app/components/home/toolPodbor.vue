<script setup lang="ts">
/**
 * Компактный блок подбора станочного инструмента на главной:
 * даёт прямые SSR-ссылки на ходовые страницы /podbor и калькулятор режимов резания,
 * не раздувая высоту страницы перед товарными полками и блоком «Для организаций».
 */
const LINKS = [
  { label: 'Пластины CNMG 1204', to: '/podbor/plastiny-cnmg-1204' },
  { label: 'Метчики М10', to: '/podbor/metchiki-m10' },
  { label: 'Плашки М12', to: '/podbor/plashki-m12' },
  { label: 'Цанги ER32', to: '/podbor/cangi-er32' },
  { label: 'Борфрезы формы F', to: '/podbor/borfrezy-forma-f' },
  { label: 'Оснастка BT40', to: '/podbor/osnastka-bt40' },
  { label: 'Калькулятор режимов резания', to: '/podbor/rezhimy-rezaniya', accent: true },
]
</script>

<template>
  <section class="podbor" aria-labelledby="home-tool-podbor-title">
    <header class="head">
      <h2 id="home-tool-podbor-title">Подбор станочного инструмента</h2>
      <UiButton variant="link" to="/podbor">Весь подбор →</UiButton>
    </header>
    <nav class="chips" aria-label="Подбор станочного инструмента по размеру">
      <NuxtLink
        v-for="item in LINKS"
        :key="item.to"
        :to="item.to"
        class="chip"
        :class="{ 'is-accent': item.accent }"
      >
        {{ item.label }}
      </NuxtLink>
    </nav>
  </section>
</template>

<style scoped>
.podbor {
  display: flex;
  flex-direction: column;
  padding: var(--space-4) var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  gap: var(--space-3);
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2) var(--space-4);
}

h2 {
  margin: 0;
  color: var(--text-strong);
  font-size: var(--text-lg);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.chip {
  display: inline-flex;
  align-items: center;
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-full);
  background: var(--surface-sunken);
  color: var(--text-strong);
  font-size: var(--text-sm);
  font-weight: 500;
  transition:
    border-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);
}

.chip:hover {
  border-color: var(--brand);
  color: var(--brand);
}

.chip.is-accent {
  border-color: var(--brand);
  background: var(--brand-soft);
  color: var(--brand);
  font-weight: 600;
}

@media (max-width: 560px) {
  .podbor {
    padding: var(--space-4);
  }
}
</style>
