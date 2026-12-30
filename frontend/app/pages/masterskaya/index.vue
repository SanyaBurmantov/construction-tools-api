<script setup lang="ts">
usePageSeo({
  title: 'Мастерская — линейка, калибр и расчёты онлайн для цеха',
  description: 'Линейка и калибр на экране, тренажёр штангенциркуля и микрометра, расшифровка маркировки, режимы резания, вес крепежа. Без регистрации, с телефона.',
  path: '/masterskaya',
})

const TOOLS = [
  { to: '/masterskaya/kalibr', title: 'Экранный калибр', text: 'Приложите болт или гайку к экрану — узнаете резьбу, шаг и ключ.' },
  { to: '/masterskaya/lineika', title: 'Линейка онлайн', text: 'Сантиметры и миллиметры в реальном размере, масштаб — по банковской карте.' },
  { to: '/masterskaya/shtangencirkul', title: 'Тренажёр штангенциркуля и микрометра', text: 'Научиться читать шкалу и проверить себя. Преподавателю — один вариант на группу по ссылке.' },
  { to: '/masterskaya/markirovka', title: 'Что написано на детали?', text: 'Расшифровка маркировки болтов, пластин, кругов и оправок: 8.8, A2-70, CNMG 120408, BT40.' },
  { to: '/masterskaya/boks-podemnik', title: 'Влезет ли подъёмник в бокс', text: 'Потолок, ширина и сеть — схема с машиной в масштабе и модели в наличии.' },
  { to: '/masterskaya/profili', title: 'Какая это бита или головка', text: 'Torx, XZN, Ribe, E-Torx: узнать профиль по рисунку и размер — приложив к экрану.' },
  { to: '/masterskaya/moment', title: 'Момент с насадкой', text: 'Сколько выставить на динамометрическом ключе с рожковой насадкой. Перевод Н·м, кгс·м и фунтов.' },
  { to: '/masterskaya/birki', title: 'QR-бирки на ящики', text: 'Наклейте на ящик с расходниками: кончились — навели камеру, позиция в заявке.' },
  { to: '/podbor/rezhimy-rezaniya', title: 'Режимы резания', text: 'Обороты и подача по материалу и инструменту.' },
  { to: '/podbor/ves-krepezha', title: 'Вес крепежа', text: 'Килограммы в штуки и обратно.' },
  { to: '/spravochnik/tablica-sverl-pod-rezbu-i-otverstiy-pod-bolt', title: 'Сверло под резьбу', text: 'Таблица свёрл под метчик и отверстий под болт.' },
]
</script>

<template>
  <div class="workshop">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Мастерская' }]" />
    <header>
      <h1>Мастерская</h1>
      <p>Инструменты, которые пригодятся у станка, на складе и на занятии. Бесплатно и без регистрации, работают с телефона.</p>
    </header>
    <ul>
      <li v-for="tool in TOOLS" :key="tool.to">
        <NuxtLink :to="tool.to">
          <strong>{{ tool.title }}</strong>
          <span>{{ tool.text }}</span>
        </NuxtLink>
      </li>
    </ul>
    <p>
      Дальше — <NuxtLink to="/podbor">подбор по размеру</NuxtLink>, <NuxtLink to="/spravochnik">справочник</NuxtLink>
      и <NuxtLink to="/zayavka">заявка списком</NuxtLink>.
    </p>
  </div>
</template>

<style scoped lang="scss">
.workshop {
  display: grid;
  gap: var(--space-5);
}

p {
  max-width: 720px;
  margin: var(--space-2) 0 0;
  color: var(--text-muted);
}

ul {
  display: grid;
  padding: 0;
  margin: 0;
  gap: var(--space-4);
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
  list-style: none;
}

li a {
  display: grid;
  height: 100%;
  align-content: start;
  padding: var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  gap: var(--space-2);
}

li a:hover {
  border-color: var(--brand);
}

strong {
  color: var(--text-strong);
}

span {
  color: var(--text-muted);
  font-size: var(--text-sm);
}
</style>
