<script setup lang="ts">
import { company } from '~/data/company'

const description =
  'Gost.by — интернет-магазин инструмента, оборудования, крепежа и расходных материалов. Магазин и самовывоз в Витебске, доставка по Беларуси.'

usePageSeo({ title: 'О компании — поставщик инструмента в Беларуси', description, path: '/about' })

const catalogSize = await useCatalogSize()
</script>

<!--
  Только проверяемые факты. Годы на рынке, дилерские статусы и цифры, которых
  нет в company.ts или на /delivery, сюда не добавлять без подтверждения
  владельца.
-->
<template>
  <section class="legal-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'О компании' }]" />
    <h1>О компании</h1>

    <p>
      «Gost.by» — интернет-магазин {{ company.name }}. В каталоге<template v-if="catalogSize"> {{ catalogSize }}:</template>
      инструмент, оборудование, крепёж и расходные материалы. Цены и наличие
      обновляются ежедневно.
    </p>

    <h2>Магазин и самовывоз</h2>
    <p>
      Магазин и пункт самовывоза находятся в Витебске:
      {{ company.storeAddress }}. Режим работы: {{ company.workingHours }}.
      Самовывоз бесплатный — после подтверждения заказа мы сообщим, когда
      товар будет готов к выдаче.
    </p>

    <h2>Доставка и оплата</h2>
    <ul>
      <li>доставка по Беларуси курьером и почтой;</li>
      <li>продажа организациям и индивидуальным предпринимателям, оплата по счёту;</li>
      <li>розничные покупки — в магазине в Витебске или по телефону.</li>
    </ul>
    <p>
      Подробнее — на странице <NuxtLink to="/delivery">«Оплата и доставка»</NuxtLink>,
      порядок оформления и подтверждения заказа — в
      <NuxtLink to="/usloviya">условиях продажи</NuxtLink>, возврат и
      гарантия — на странице <NuxtLink to="/garantiya">«Гарантия и сервис»</NuxtLink>.
    </p>

    <h2>Контакты</h2>
    <StorefrontCompanyRequisites variant="contacts" />

    <h2>Реквизиты</h2>
    <StorefrontCompanyRequisites variant="legal" />
  </section>
</template>

