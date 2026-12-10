import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { QUICK_QUESTIONS } from '../../data/mock-ops';
import { ChatMessage } from '../../data/models';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { CH, axis, chartOpts } from '../../shared/format';
import { ChartComponent } from '../../shared/chart.component';
import { IconComponent } from '../../shared/icon.component';
import { MdPipe } from '../../shared/ui';

type Msg = ChatMessage & { chart?: any };

@Component({
  selector: 'app-assistant',
  standalone: true,
  imports: [FormsModule, MdPipe, IconComponent, ChartComponent],
  template: `
    <div class="page">
      <section class="card conv">
        <div class="msgs" #scroller>
          @if (messages().length === 0) {
            <div class="welcome">
              <span class="hero-ic"><ui-icon name="sparkles" [size]="26" /></span>
              <h2>Merhaba, size nasıl yardımcı olabilirim?</h2>
              <p class="muted">SAP hatalarınızı, olaylarınızı ve çözüm adımlarını sorabilirsiniz. Yalnızca {{ data.currentTenant().short_name }} verileriyle cevap veririm.</p>
              <div class="starters">
                @for (q of quick; track q; let k = $index) {
                  <button class="st" [attr.data-t]="k" (click)="ask(q)">
                    <span class="st-ic"><ui-icon [name]="starterIcons[k]" [size]="18" /></span>
                    <span class="st-k">{{ starterLabels[k] }}</span>
                    <span class="st-q">{{ q }}</span>
                  </button>
                }
              </div>
            </div>
          }

          @for (m of messages(); track $index) {
            @if (m.role === 'user') {
              <div class="u"><div>{{ m.text }}</div></div>
            } @else {
              <div class="brow">
              <span class="bav"><ui-icon name="sparkles" [size]="16" /></span>
              <div class="b">
                <div class="txt" [innerHTML]="m.text | md"></div>

                @if (m.table) {
                  <div class="tbl-wrap inner mt-1">
                    <table class="tbl">
                      <thead><tr>@for (h of cols(m.table); track h) { <th>{{ h }}</th> }</tr></thead>
                      <tbody>@for (r of m.table; track $index) { <tr>@for (h of cols(m.table); track h) { <td>{{ r[h] }}</td> }</tr> }</tbody>
                    </table>
                  </div>
                }
                @if (m.chart) {
                  <div class="mt-1"><ui-chart type="bar" [data]="m.chart" [options]="barOpts" height="200px" /></div>
                }
                @if (m.steps) {
                  <ol class="steps mt-1">@for (s of m.steps; track $index) { <li><b>{{ $index + 1 }}</b><div [innerHTML]="s | md"></div></li> }</ol>
                }
                @if (m.actions) {
                  <div class="row wrap mt-2">
                    <button class="btn sm" (click)="data.notify('Teşekkürler! Geri bildiriminiz kaydedildi.')"><ui-icon name="thumbsUp" [size]="14" /> İşe yaradı</button>
                    <button class="btn sm" (click)="data.notify('Konuşma BTC danışmanınıza iletildi.', 'info', 'İletildi')"><ui-icon name="user" [size]="14" /> Danışmana ilet</button>
                  </div>
                }
                @if (m.sql || m.references) {
                  <details class="more mt-1">
                    <summary>Teknik ayrıntılar</summary>
                    <div class="in">
                      @if (m.references) { <p class="small muted">Kaynak: {{ m.references.join(', ') }}</p> }
                      @if (m.sql) { <pre class="code">{{ m.sql }}</pre> }
                    </div>
                  </details>
                }
              </div>
              </div>
            }
          }
          @if (typing()) {
            <div class="brow"><span class="bav"><ui-icon name="sparkles" [size]="16" /></span><div class="b dots"><i></i><i></i><i></i></div></div>
          }
        </div>

        <div class="composer">
          <div class="cbox">
            @if (messages().length) {
              <button class="btn icon ghost" (click)="reset()" title="Yeni sohbet" aria-label="Yeni sohbet"><ui-icon name="plus" [size]="18" /></button>
            }
            <input [(ngModel)]="draft" (keydown.enter)="ask(draft)" placeholder="Sorunuzu yazın… ör. Dün fatura hatası çözüldü mü?" aria-label="Soru" />
            <button class="btn primary icon" [disabled]="!draft.trim() || typing()" (click)="ask(draft)" title="Gönder" aria-label="Gönder"><ui-icon name="send" [size]="18" /></button>
          </div>
          <span class="hint">Enter ile gönderin · Cevaplar bilgilendirme amaçlıdır, kritik işlemlerde danışmanınıza danışın.</span>
        </div>
      </section>
    </div>
  `,
  styles: [`
    .conv { display: flex; flex-direction: column; height: calc(100vh - 110px); min-height: 560px; overflow: hidden; background: linear-gradient(180deg, #f5f8ff 0%, #fff 45%); }
    .msgs { flex: 1; padding: 32px 28px 12px; display: flex; flex-direction: column; gap: 22px; overflow: auto; }
    .msgs > * { width: 100%; max-width: 860px; margin-left: auto; margin-right: auto; }
    .welcome { margin: auto; text-align: center; max-width: 760px !important; }
    .hero-ic { width: 60px; height: 60px; border-radius: 50%; display: inline-grid; place-items: center; background: linear-gradient(135deg, var(--c-blue), var(--c-violet)); color: #fff; box-shadow: 0 10px 24px -10px rgba(47, 91, 211, .6); }
    .welcome h2 { font-size: 26px; line-height: 1.25; letter-spacing: -.02em; margin-top: 16px; }
    .welcome > p { margin: 8px auto 0; font-size: 14.5px; max-width: 560px; line-height: 1.55; }
    .starters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 28px; text-align: left; }
    .st { text-align: left; display: grid; grid-template-columns: 40px minmax(0, 1fr); grid-template-rows: auto auto; column-gap: 12px; row-gap: 2px; align-items: center; padding: 14px 16px; border-radius: var(--r-lg); border: 1px solid var(--line); background: #fff; font: inherit; color: inherit; cursor: pointer; transition: border-color .15s, transform .15s, box-shadow .15s; }
    .st:hover { border-color: var(--st-c); transform: translateY(-1px); box-shadow: 0 8px 20px -14px rgba(15, 23, 41, .35); }
    .st-ic { grid-row: 1 / 3; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: var(--st-soft); color: var(--st-c); }
    .st-k { font-size: 12px; font-weight: 600; color: var(--st-c); }
    .st-q { font-size: 14px; font-weight: 500; line-height: 1.4; }
    .st[data-t='0'] { --st-c: var(--c-blue); --st-soft: var(--c-blue-soft); }
    .st[data-t='1'] { --st-c: var(--c-teal); --st-soft: var(--c-teal-soft); }
    .st[data-t='2'] { --st-c: var(--c-violet); --st-soft: var(--c-violet-soft); }
    .st[data-t='3'] { --st-c: var(--c-peach); --st-soft: var(--c-peach-soft); }
    .u { display: flex; justify-content: flex-end; }
    .u > div { background: var(--navy); color: #fff; padding: 12px 18px; border-radius: 20px 20px 6px 20px; max-width: 75%; line-height: 1.5; }
    .brow { display: flex; gap: 12px; align-items: flex-start; }
    .bav { width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0; display: grid; place-items: center; background: linear-gradient(135deg, var(--c-blue), var(--c-violet)); color: #fff; }
    .b { flex: 1; min-width: 0; line-height: 1.65; font-size: 14.5px; background: #fff; border: 1px solid var(--line); border-radius: 6px 20px 20px 20px; padding: 16px 20px; }
    .inner { background: #fff; border-radius: var(--r-md); border: 1px solid var(--line); }
    .b details.more > summary { padding: 12px 0 0; }
    .b details.more > .in { padding: 8px 0 0; }
    .dots { flex: 0 0 auto; display: flex; gap: 6px; align-items: center; padding: 14px 18px; }
    .dots i { width: 7px; height: 7px; border-radius: 50%; background: var(--c-blue); animation: bl 1.2s infinite; }
    .dots i:nth-child(2) { animation-delay: .2s; } .dots i:nth-child(3) { animation-delay: .4s; }
    @keyframes bl { 50% { opacity: .25; } }
    .composer { padding: 14px 28px 18px; display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .cbox { width: 100%; max-width: 860px; display: flex; align-items: center; gap: 8px; padding: 8px 8px 8px 22px; border: 1px solid var(--line-2); border-radius: var(--pill); background: #fff; box-shadow: 0 10px 30px -18px rgba(15, 23, 41, .35); transition: border-color .15s, box-shadow .15s; }
    .cbox:focus-within { border-color: var(--c-blue); box-shadow: 0 0 0 4px var(--c-blue-soft); }
    .cbox input { flex: 1; min-width: 0; height: 44px; border: 0; outline: 0; background: none; font: inherit; font-size: 15px; color: var(--text); }
    .cbox input::placeholder { color: var(--text-3); }
    .cbox .btn { width: 44px; height: 44px; flex-shrink: 0; }
    .hint { font-size: 12px; color: var(--text-3); text-align: center; }
    @media (max-width: 720px) { .starters { grid-template-columns: minmax(0, 1fr); } }
  `],
})
export class AssistantPage {
  data = inject(SentinelDataService);
  private route = inject(ActivatedRoute);
  private scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  quick = QUICK_QUESTIONS.slice(0, 4);
  starterIcons = ['alert', 'chart', 'wrench', 'clock'];
  starterLabels = ['Sık tekrar eden hatalar', 'Haftalık özet', 'Nasıl çözerim?', 'Durum sorgula'];
  messages = signal<Msg[]>([]);
  typing = signal(false);
  draft = '';
  barOpts = chartOpts({ plugins: { legend: { display: false } }, scales: { x: axis(undefined, false), y: axis() } });

  constructor() {
    const q = this.route.snapshot.queryParamMap.get('q');
    if (q) setTimeout(() => this.ask(q));
  }

  ask(text: string) {
    text = text.trim();
    if (!text || this.typing()) return;
    this.draft = '';
    this.messages.update(m => [...m, { role: 'user', text }]);
    this.typing.set(true);
    this.scroll();
    setTimeout(() => {
      const ans: Msg = { ...this.data.answer(text) };
      if (ans.bars) ans.chart = this.barData(ans.bars);
      this.messages.update(m => [...m, ans]);
      this.typing.set(false);
      this.scroll();
    }, 900);
  }
  reset() { this.messages.set([]); }
  cols(t: Record<string, string>[]) { return Object.keys(t[0] ?? {}); }
  barData(b: { label: string; value: number }[]) {
    return { labels: b.map(x => x.label), datasets: [{ label: 'Olay', data: b.map(x => x.value), backgroundColor: CH.navy, borderRadius: 4, borderSkipped: false, maxBarThickness: 38 }] };
  }
  private scroll() { setTimeout(() => { const el = this.scroller()?.nativeElement; if (el) el.scrollTop = el.scrollHeight; }, 40); }
}
