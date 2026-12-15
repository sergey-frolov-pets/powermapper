<script setup lang="ts">
import { computed } from "vue";
import type { Component } from "vue";
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  AlignHorizontalSpaceAround,
  ArrowLeftRight,
  ArrowRight,
  Braces,
  Camera,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  ClipboardCopy,
  Cloud,
  Contrast,
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode,
  FileImage,
  FilePlus,
  FileSpreadsheet,
  FileText,
  Film,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  GitCompare,
  Globe,
  History,
  House,
  IdCard,
  Image,
  ImageDown,
  Expand,
  LayoutGrid,
  Library,
  List,
  Lock,
  LockOpen,
  Moon,
  Pencil,
  Play,
  Plus,
  Presentation,
  Redo2,
  RefreshCw,
  RotateCcw,
  Rows3,
  Save,
  Scaling,
  Settings,
  Share2,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  SquareCheck,
  SquarePen,
  SquareSplitHorizontal,
  SquareSplitVertical,
  Star,
  Sun,
  Table,
  Trash2,
  Undo2,
  Unlink,
  Upload,
  User,
  WandSparkles,
  X,
  ZoomIn,
  ZoomOut,
} from "@lucide/vue";

export type ActionIconName =
  | "home"
  | "back"
  | "next"
  | "arrow-down"
  | "folder-open"
  | "save"
  | "share"
  | "check"
  | "clipboard-copy"
  | "copy"
  | "trash"
  | "refresh"
  | "sun"
  | "moon"
  | "library"
  | "snippets"
  | "plus"
  | "export"
  | "import"
  | "zoom-in"
  | "zoom-out"
  | "edit"
  | "settings"
  | "close"
  | "history"
  | "undo"
  | "redo"
  | "ai"
  | "syntax-help"
  | "transfer"
  | "open-link"
  | "eye"
  | "eye-off"
  | "star"
  | "cloud"
  | "shield"
  | "globe"
  | "unlink"
  | "user"
  | "more"
  | "code"
  | "table-paste"
  | "builder"
  | "session-compare"
  | "split-vertical"
  | "split-horizontal"
  | "center-line"
  | "fit"
  | "file-plus"
  | "play"
  | "stop"
  | "film"
  | "file-code"
  | "contrast"
  | "id-card"
  | "rows"
  | "list"
  | "layout"
  | "folder-plus"
  | "folder"
  | "folder-input"
  | "check-square"
  | "image"
  | "file-image"
  | "image-down"
  | "file-text"
  | "archive"
  | "camera"
  | "lock"
  | "lock-open"
  | "pencil"
  | "chevron-down"
  | "chevron-right"
  | "smartphone"
  | "sheet"
  | "presentation"
  | "wand"
  | "rotate"
  | "resize";

const props = withDefaults(
  defineProps<{
    name: ActionIconName;
    size?: "sm" | "default" | "large";
  }>(),
  {
    size: "default",
  },
);

const ICON_PX = { sm: 16, default: 20, large: 22 } as const;

const ICON_MAP: Record<ActionIconName, Component> = {
  home: House,
  back: ArrowLeft,
  next: ArrowRight,
  "arrow-down": ArrowDown,
  "folder-open": FolderOpen,
  save: Save,
  share: Share2,
  check: CircleCheck,
  "clipboard-copy": ClipboardCopy,
  copy: Copy,
  trash: Trash2,
  refresh: RefreshCw,
  sun: Sun,
  moon: Moon,
  library: Library,
  snippets: Braces,
  plus: Plus,
  export: Upload,
  import: Download,
  "zoom-in": ZoomIn,
  "zoom-out": ZoomOut,
  edit: SquarePen,
  settings: Settings,
  close: X,
  history: History,
  undo: Undo2,
  redo: Redo2,
  ai: Sparkles,
  "syntax-help": CircleHelp,
  transfer: ArrowLeftRight,
  "open-link": ExternalLink,
  eye: Eye,
  "eye-off": EyeOff,
  star: Star,
  cloud: Cloud,
  shield: Shield,
  globe: Globe,
  unlink: Unlink,
  user: User,
  more: Ellipsis,
  code: Braces,
  "table-paste": Table,
  builder: SlidersHorizontal,
  "session-compare": GitCompare,
  "split-vertical": SquareSplitVertical,
  "split-horizontal": SquareSplitHorizontal,
  "center-line": AlignHorizontalSpaceAround,
  fit: Expand,
  "file-plus": FilePlus,
  play: Play,
  stop: Square,
  film: Film,
  "file-code": FileCode,
  contrast: Contrast,
  "id-card": IdCard,
  rows: Rows3,
  list: List,
  layout: LayoutGrid,
  "folder-plus": FolderPlus,
  folder: Folder,
  "folder-input": FolderInput,
  "check-square": SquareCheck,
  image: Image,
  "file-image": FileImage,
  "image-down": ImageDown,
  "file-text": FileText,
  archive: Archive,
  camera: Camera,
  lock: Lock,
  "lock-open": LockOpen,
  pencil: Pencil,
  "chevron-down": ChevronDown,
  "chevron-right": ChevronRight,
  smartphone: Smartphone,
  sheet: FileSpreadsheet,
  presentation: Presentation,
  wand: WandSparkles,
  rotate: RotateCcw,
  resize: Scaling,
};

const iconComponent = computed(() => ICON_MAP[props.name]);
const iconSize = computed(() => ICON_PX[props.size]);
</script>

<template>
  <component
    :is="iconComponent"
    class="action-icon"
    :class="{ 'action-icon--large': size === 'large' }"
    :size="iconSize"
    :stroke-width="1.8"
    aria-hidden="true"
  />
</template>

<style scoped>
.action-icon {
  display: block;
  flex-shrink: 0;
}

.action-icon--large {
  width: 22px;
  height: 22px;
}
</style>
