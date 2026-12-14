<script setup lang="ts">
import ActionIcon from "@/components/icons/ActionIcon.vue";
import { guideHref } from "@/core/docs/guide-html";
import { tt } from "@/constants/tooltipMessages";
import { useAppLocale } from "@/composables/useAppLocale";

withDefaults(defineProps<{
  testId?: string;
}>(), { testId: "open-guide" });

const { locale } = useAppLocale();
</script>

<template>
  <a
    class="guide-link"
    :href="guideHref()"
    target="_blank"
    rel="noopener noreferrer"
    :data-testid="testId"
    :aria-label="tt('sidebar.guide', locale)"
    :title="tt('sidebar.guide', locale)"
  >
    <ActionIcon name="syntax-help" size="sm" />
  </a>
</template>
