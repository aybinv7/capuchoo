<template>
  <section class="sign-in-step grid gap-x-4" :class="{ 'sign-in-step--last': props.last }">
    <span
      class="sign-in-step__marker mono type-label-large flex size-8 items-center justify-center rounded-full"
      :class="
        props.done
          ? 'bg-select-container text-on-select-container'
          : 'bg-surface-container-highest text-on-surface'
      "
      aria-hidden="true"
    >
      <i-ms-check-rounded v-if="props.done" class="size-5" />
      <template v-else>{{ props.number }}</template>
    </span>
    <h2 class="type-title-small-emphasized m-0 self-center text-on-surface">{{ props.title }}</h2>
    <span class="sign-in-step__rail" aria-hidden="true" />
    <div class="flex flex-col gap-3 pt-3 pb-2">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * One numbered step of adding a server, joined to the next by a rail; the number turns into a
 * check once its part is filled in, so the form reads as progress rather than as four fields.
 */
const props = defineProps<{ number: number; title: string; done: boolean; last?: boolean }>();
</script>

<style scoped>
.sign-in-step {
  grid-template-columns: 2rem 1fr;
  grid-template-rows: auto 1fr;
}
.sign-in-step__rail {
  justify-self: center;
  width: 2px;
  margin-top: 6px;
  border-radius: 1px;
  background: var(--md-sys-color-outline-variant);
}
.sign-in-step--last .sign-in-step__rail {
  background: transparent;
}
</style>
