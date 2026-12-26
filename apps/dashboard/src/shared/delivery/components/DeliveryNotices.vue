<script setup lang="ts">
import { TriangleAlert } from "@lucide/vue";
import { computed } from "vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { deliveryNotices, type NoticeFacts } from "../lib/notices";

const props = defineProps<NoticeFacts>();

const notices = computed(() => deliveryNotices(props));
</script>

<template>
  <div v-if="notices.length" class="space-y-2" aria-live="polite">
    <Alert
      v-for="notice in notices"
      :key="notice.id"
      class="border-warning/40 bg-warning-soft/50 py-2.5"
    >
      <TriangleAlert class="text-warning" />
      <AlertDescription class="text-foreground text-pretty">{{ notice.text }}</AlertDescription>
    </Alert>
  </div>
</template>
