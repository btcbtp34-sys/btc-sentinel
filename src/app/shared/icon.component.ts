import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  Activity, ArrowDownRight, ArrowLeftRight, ArrowRight, ArrowUpRight, Bell, BookOpen, Bot, Building2, CalendarClock, ChartColumn, ChartPie,
  Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, CircleX, Clock, Copy, Cpu, Database, ExternalLink, Eye, FileText,
  Funnel, Gauge, Hash, HeartPulse, History, House, Inbox, Info, KeyRound, Layers, LayoutDashboard, Lock, LogOut, LucideAngularModule,
  LucideIconData, Mail, Menu, MessageCircle, MessageSquare, Minus, MonitorDot, Moon, Sun, PanelLeft, Pause, Play, Plus, RefreshCw, Search, Send, Server, Settings,
  ShieldCheck, Siren, SlidersHorizontal, Sparkles, Terminal, ThumbsUp, Ticket, Timer, TriangleAlert, Upload, User, UserCheck, Users, Workflow,
  Wrench, X, Zap, Pencil, Phone, PhoneCall, PhoneOff, RotateCcw, Trash2,
} from 'lucide-angular';

const MAP: Record<string, LucideIconData> = {
  activity: Activity, arrowDown: ArrowDownRight, arrowLR: ArrowLeftRight, arrowRight: ArrowRight, arrowUp: ArrowUpRight, bell: Bell, book: BookOpen,
  bot: Bot, building: Building2, calendar: CalendarClock, chart: ChartColumn, pie: ChartPie, check: Check, chevronDown: ChevronDown,
  chevronLeft: ChevronLeft, chevronRight: ChevronRight, alertCircle: CircleAlert, checkCircle: CircleCheck, xCircle: CircleX, clock: Clock,
  copy: Copy, cpu: Cpu, database: Database, external: ExternalLink, eye: Eye, file: FileText, funnel: Funnel, gauge: Gauge, hash: Hash,
  pulse: HeartPulse, history: History, home: House, inbox: Inbox, info: Info, key: KeyRound, layers: Layers, dashboard: LayoutDashboard,
  lock: Lock, logout: LogOut, mail: Mail, menu: Menu, message: MessageCircle, messages: MessageSquare, minus: Minus, monitor: MonitorDot, moon: Moon, sun: Sun,
  panel: PanelLeft, pause: Pause, play: Play, plus: Plus, refresh: RefreshCw, search: Search, send: Send, server: Server, settings: Settings, shield: ShieldCheck,
  siren: Siren, sliders: SlidersHorizontal, sparkles: Sparkles, terminal: Terminal, thumbsUp: ThumbsUp, ticket: Ticket, timer: Timer,
  alert: TriangleAlert, upload: Upload, user: User, userCheck: UserCheck, users: Users, workflow: Workflow, wrench: Wrench, x: X, zap: Zap,
  edit: Pencil, phone: Phone, phoneCall: PhoneCall, phoneOff: PhoneOff, reset: RotateCcw, trash: Trash2,
};

/** Uygulama genelindeki ikon bileşeni (Lucide, ISC lisanslı) */
@Component({
  selector: 'ui-icon',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<lucide-icon [img]="img()" [size]="size()" [strokeWidth]="stroke()" />`,
  styles: [':host{display:inline-flex;line-height:0;flex-shrink:0} :host ::ng-deep svg{display:block}'],
})
export class IconComponent {
  name = input.required<string>();
  size = input(18);
  stroke = input(2);
  img = computed(() => MAP[this.name()] ?? Info);
}
