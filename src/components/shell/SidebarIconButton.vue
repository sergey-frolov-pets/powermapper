<script setup lang="ts">
/**
 * Кнопка сайдбара: иконка Lucide и тултип (aria-label + hover / долгий тап).
 */
import IconButton from "@/components/IconButton.vue";
import ActionIcon from "@/components/icons/ActionIcon.vue";
import type { ActionIconName } from "@/components/icons/ActionIcon.vue";

const props = defineProps<{
  label: string;
  name: ActionIconName;
  disabled?: boolean;
  pressed?: boolean;
  primary?: boolean;
  danger?: boolean;
  size?: "sm" | "md";
  extraClass?: string;
  testId?: string;
}>();

const emit = defineEmits<{
  click: [event: MouseEvent];
}>();

function extra(): string | undefined {
  const parts = [props.extraClass, props.danger ? "danger" : ""].filter(Boolean);
  return parts.length ? parts.join(" ") : undefined;
}
</script>

<template>
  <IconButton
    :label="label"
    :disabled="disabled"
    :pressed="pressed"
    :primary="primary"
    :size="size === 'sm' ? 'sm' : 'md'"
    :extra-class="extra()"
    :data-testid="testId"
    @click="emit('click', $event)"
  >
    <ActionIcon :name="name" :size="size === 'sm' ? 'sm' : 'default'" />
  </IconButton>
</template>
