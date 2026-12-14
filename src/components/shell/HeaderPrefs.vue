<script setup lang="ts">
/**
 * Язык оболочки и тема холста в шапке.
 * Список языков — тот же, что у code2graph (SUPPORTED_LOCALES).
 */
import { useAppLocale } from "@/composables/useAppLocale";
import { LOCALE_LABELS, SUPPORTED_LOCALES, isAppLocale } from "@/constants/i18n";
import { tt } from "@/constants/tooltipMessages";
import { THEME_NAMES, type ThemeName } from "@/core/theme";
import ActionIcon from "@/components/icons/ActionIcon.vue";
import SidebarIconButton from "@/components/shell/SidebarIconButton.vue";

withDefaults(defineProps<{
  theme: ThemeName;
  showInstall?: boolean;
  iosTipOpen?: boolean;
  /** Разные data-testid, когда шапка есть и в сайдбаре, и на узком экране. */
  testPrefix?: string;
}>(), { testPrefix: "sidebar", showInstall: false, iosTipOpen: false });

const emit = defineEmits<{
  "update:theme": [name: ThemeName];
  install: [];
  dismissIosTip: [];
}>();

const { locale, setLocale } = useAppLocale();

function ttT(key: string): string {
  return tt(key, locale.value);
}

function onLocale(event: Event): void {
  const value = (event.target as HTMLSelectElement).value;
  if (isAppLocale(value)) setLocale(value);
}

function themeIcon(name: ThemeName): "sun" | "moon" | "contrast" {
  if (name === "light") return "sun";
  if (name === "dark") return "moon";
  return "contrast";
}

function themeLabel(name: ThemeName): string {
  if (name === "light") return ttT("sidebar.theme.light");
  if (name === "dark") return ttT("sidebar.theme.dark");
  return ttT("sidebar.theme.mono");
}
</script>

<template>
  <div class="header-prefs-wrap">
  <div class="header-prefs">
    <label class="locale-field">
      <ActionIcon v-if="testPrefix === 'sidebar'" class="locale-globe" name="globe" size="sm" />
      <span class="sr-only">{{ ttT("sidebar.language") }}</span>
      <select
        class="locale-select"
        :data-testid="`${testPrefix}-locale`"
        :value="locale"
        :aria-label="ttT('sidebar.language')"
        @change="onLocale"
      >
        <option v-for="code in SUPPORTED_LOCALES" :key="code" :value="code">
          {{ LOCALE_LABELS[code] }}
        </option>
      </select>
    </label>
    <div class="icon-row header-themes" role="group" :aria-label="ttT('sidebar.theme')">
      <SidebarIconButton
        v-for="name in THEME_NAMES"
        :key="name"
        size="sm"
        :name="themeIcon(name)"
        :pressed="theme === name"
        :label="themeLabel(name)"
        :test-id="`${testPrefix}-theme-${name}`"
        @click="emit('update:theme', name)"
      />
      <SidebarIconButton
        v-if="showInstall"
        name="smartphone"
        size="sm"
        extra-class="btn-install"
        :label="ttT('sidebar.install')"
        :test-id="testPrefix === 'sidebar' ? 'install-pwa' : `${testPrefix}-install`"
        @click="emit('install')"
      />
    </div>
  </div>
  <p v-if="iosTipOpen" class="ios-tip" role="status">
    На iPhone/iPad: «Поделиться» → «На экран „Домой“».
    <SidebarIconButton
      name="check"
      size="sm"
      :label="ttT('sidebar.dismissTip')"
      @click="emit('dismissIosTip')"
    />
  </p>
  </div>
</template>
