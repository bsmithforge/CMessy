// How each kind of field looks.

import {
  AlignLeftIcon,
  ArrowUpRightIcon,
  AtSignIcon,
  CalendarClockIcon,
  CalendarIcon,
  CircleDotIcon,
  GlobeIcon,
  HashIcon,
  ListChecksIcon,
  type LucideIcon,
  PaperclipIcon,
  PhoneIcon,
  PilcrowIcon,
  TagsIcon,
  ToggleLeftIcon,
  TypeIcon,
} from 'lucide-react'
import type { Kind } from '../../shared/types.ts'

export const kindIcons: Record<Kind, LucideIcon> = {
  text: TypeIcon,
  long_text: AlignLeftIcon,
  rich_text: PilcrowIcon,
  number: HashIcon,
  toggle: ToggleLeftIcon,
  date: CalendarIcon,
  date_time: CalendarClockIcon,
  choice: CircleDotIcon,
  choices: ListChecksIcon,
  tags: TagsIcon,
  link: ArrowUpRightIcon,
  file: PaperclipIcon,
  url: GlobeIcon,
  email: AtSignIcon,
  phone: PhoneIcon,
}
