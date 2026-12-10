/**
 * Each toolkit piece's props, by name: what its element takes, for an app's own wrappers, and to
 * look an option up instead of guessing it (`TabsProps<T>["tabs"]` is `Tab<T>[]`, whose key is
 * `value`). Each is React's `ComponentProps` of the piece, generic where the piece is.
 */
import type { ComponentProps } from "react";
import type { AppBar, TopBar } from "./app-bar.tsx";
import type { Autocomplete } from "./autocomplete.tsx";
import type { Avatar } from "./avatar.tsx";
import type { Badge } from "./badge.tsx";
import type { Card } from "./card.tsx";
import type { Checkbox } from "./checkbox.tsx";
import type { Chip } from "./chip.tsx";
import type { DatePicker, DateRangePicker } from "./date-picker.tsx";
import type { DateTimePicker, TimeFields } from "./date-time-picker.tsx";
import type { DetailList } from "./detail-list.tsx";
import type { Dialog } from "./dialog.tsx";
import type { Drawer } from "./drawer.tsx";
import type { EmptyState } from "./empty-state.tsx";
import type { Field } from "./field.tsx";
import type { FileInput } from "./file-input.tsx";
import type { Form } from "./form.tsx";
import type { Grid, GridItem } from "./grid.tsx";
import type { Icon } from "./icon.tsx";
import type { Input } from "./input.tsx";
import type { ListGroup } from "./list-group.tsx";
import type { LiveClock } from "./live-clock.tsx";
import type { LongText } from "./long-text.tsx";
import type { Menu } from "./menu.tsx";
import type { Notice } from "./notice.tsx";
import type { Page } from "./page.tsx";
import type { Pagination } from "./pagination.tsx";
import type { MultiPicker, Picker } from "./picker.tsx";
import type { Popover } from "./popover.tsx";
import type { Radio } from "./radio.tsx";
import type { RowsEditor } from "./rows-editor.tsx";
import type { Screen } from "./screen.tsx";
import type { Select } from "./select.tsx";
import type { Skeleton } from "./skeleton.tsx";
import type { Spinner } from "./spinner.tsx";
import type { Split } from "./split.tsx";
import type { Stack } from "./stack.tsx";
import type { Switch } from "./switch.tsx";
import type { Tabs } from "./tabs.tsx";
import type { TagsInput } from "./tags-input.tsx";
import type { Heading, Text } from "./text.tsx";
import type { Textarea } from "./textarea.tsx";
import type { TileGrid } from "./tile-grid.tsx";
import type { Time } from "./time.tsx";
import type { Toasts } from "./toast.tsx";
import type { Toolbar } from "./toolbar.tsx";
import type { Tooltip } from "./tooltip.tsx";

// Layout.
export type PageProps = ComponentProps<typeof Page>;
export type ScreenProps = ComponentProps<typeof Screen>;
export type StackProps = ComponentProps<typeof Stack>;
export type GridProps = ComponentProps<typeof Grid>;
export type GridItemProps = ComponentProps<typeof GridItem>;
export type ToolbarProps = ComponentProps<typeof Toolbar>;
export type SplitProps = ComponentProps<typeof Split>;
export type CardProps = ComponentProps<typeof Card>;
export type ListGroupProps = ComponentProps<typeof ListGroup>;
export type TabsProps<T extends string = string> = Parameters<typeof Tabs<T>>[0];
export type TextProps = ComponentProps<typeof Text>;
export type HeadingProps = ComponentProps<typeof Heading>;
// Fields.
export type FormProps = ComponentProps<typeof Form>;
export type FieldProps = ComponentProps<typeof Field>;
export type InputProps = ComponentProps<typeof Input>;
export type TextareaProps = ComponentProps<typeof Textarea>;
export type SelectProps = ComponentProps<typeof Select>;
export type CheckboxProps = ComponentProps<typeof Checkbox>;
export type RadioProps = ComponentProps<typeof Radio>;
export type SwitchProps = ComponentProps<typeof Switch>;
export type PickerProps<T extends string = string> = Parameters<typeof Picker<T>>[0];
export type MultiPickerProps<T extends string = string> = Parameters<typeof MultiPicker<T>>[0];
export type AutocompleteProps = ComponentProps<typeof Autocomplete>;
export type TagsInputProps = ComponentProps<typeof TagsInput>;
export type FileInputProps = ComponentProps<typeof FileInput>;
export type RowsEditorProps<R> = Parameters<typeof RowsEditor<R>>[0];
export type DatePickerProps = ComponentProps<typeof DatePicker>;
export type DateRangePickerProps = ComponentProps<typeof DateRangePicker>;
export type DateTimePickerProps = ComponentProps<typeof DateTimePicker>;
export type TimeFieldsProps = ComponentProps<typeof TimeFields>;
// Overlays.
export type DialogProps = ComponentProps<typeof Dialog>;
export type DrawerProps = ComponentProps<typeof Drawer>;
export type MenuProps = ComponentProps<typeof Menu>;
export type PopoverProps = ComponentProps<typeof Popover>;
export type TooltipProps = ComponentProps<typeof Tooltip>;
export type ToastsProps = ComponentProps<typeof Toasts>;
// Data and status.
export type BadgeProps = ComponentProps<typeof Badge>;
export type ChipProps = ComponentProps<typeof Chip>;
export type AvatarProps = ComponentProps<typeof Avatar>;
export type NoticeProps = ComponentProps<typeof Notice>;
export type EmptyStateProps = ComponentProps<typeof EmptyState>;
export type DetailListProps = ComponentProps<typeof DetailList>;
export type PaginationProps = ComponentProps<typeof Pagination>;
export type SpinnerProps = ComponentProps<typeof Spinner>;
export type SkeletonProps = ComponentProps<typeof Skeleton>;
export type TimeProps = ComponentProps<typeof Time>;
export type LongTextProps = ComponentProps<typeof LongText>;
export type IconProps = ComponentProps<typeof Icon>;
// An app's own frame.
export type AppBarProps = ComponentProps<typeof AppBar>;
export type TopBarProps = ComponentProps<typeof TopBar>;
export type TileGridProps = ComponentProps<typeof TileGrid>;
export type LiveClockProps = ComponentProps<typeof LiveClock>;
