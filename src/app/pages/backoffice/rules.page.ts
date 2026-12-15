import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CALL_LABEL, CriticalService, ruleHits } from '../../data/critical.service';
import { OrgService } from '../../data/org.service';
import { CriticalRule } from '../../data/org-seed';
import { SentinelDataService } from '../../data/sentinel-data.service';
import { Env } from '../../data/systems';
import { DrawerComponent } from '../../shared/drawer.component';
import { IconComponent } from '../../shared/icon.component';

/** Backoffice > Hata kuralları: hangi SAP hatası kritik sayılır ve arama başlatır. Yandaki alanda örnek alarmla denenir. */
@Component({
  selector: 'app-bo-rules',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, DrawerComponent],
  template: `
    <div class="page two">
      <section class="card">
        <div class="toolbar dt-bar"><h2>Kritik hata kuralları</h2><span class="grow"></span><button class="btn sm primary" type="button" (click)="add()"><ui-icon name="plus" [size]="14" /> Kural</button></div>
        <div class="tbl-wrap">
          <table class="dt">
            <thead><tr><th>Kural</th><th>Key</th><th>Ortam</th><th>Kapsam</th><th>Bekleme</th><th>Açık</th></tr></thead>
            <tbody>
              @for (r of org.rules(); track r.id) {
                <tr class="rw" tabindex="0" [class.off]="!r.active" [class.on]="hit()?.id === r.id" (click)="edit.set({ ...r })" (keydown.enter)="edit.set({ ...r })">
                  <td><span class="t1">{{ r.name }}</span><span class="t2 mono">{{ r.id }}</span></td>
                  <td><span class="mono key" [title]="r.key">{{ r.key }}</span><span class="t2">{{ r.match === 'EXACT' ? 'Tam eşleşme' : 'İçerir' }}</span></td>
                  <td><span class="tag sm outline">{{ r.env === 'PRD' ? 'Sadece PRD' : 'Tümü' }}</span></td>
                  <td>{{ r.customerId ? data.tenantById(r.customerId)?.short_name : 'Tüm müşteriler' }}</td>
                  <td>{{ r.cooldownMin }} dk</td>
                  <td (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()"><label class="toggle"><input type="checkbox" [checked]="r.active" (change)="flip(r)" [attr.aria-label]="r.name + ' kuralı açık'"><span></span></label></td>
                </tr>
              } @empty { <tr><td colspan="6" class="empty-s">Kural yok. Kural eklenene kadar hiçbir alarm arama başlatmaz.</td></tr> }
            </tbody>
          </table>
        </div>
      </section>

      <section class="card try">
        <div class="card-h"><h3>Örnek alarmla dene</h3></div>
        <div class="card-b form">
          <div class="field"><label for="sm">Müşteri</label><select id="sm" class="select" [ngModel]="cust()" (ngModelChange)="cust.set($event)">@for (t of org.tenants(); track t.tenant_id) { <option [value]="t.tenant_id">{{ t.short_name }}</option> }</select></div>
          <div class="field"><label for="se">Sistem</label><select id="se" class="select" [ngModel]="sys()" (ngModelChange)="sidSel.set($event)">@for (s of systems(); track s.sid) { <option [value]="s.sid">{{ s.sid }} / {{ s.env }}</option> }</select></div>
          <div class="field"><label for="st">Alarm metni</label><textarea id="st" class="textarea mono" rows="3" [ngModel]="text()" (ngModelChange)="text.set($event)"></textarea></div>
          <div class="chips">@for (x of samples; track x) { <button type="button" class="pick" (click)="text.set(x)">{{ x }}</button> }</div>

          @if (text().trim()) {
            @if (hit(); as h) { <p class="note green"><ui-icon name="check" [size]="16" /><span><b>{{ h.id }} {{ h.name }}</b> ile eşleşiyor.</span></p> }
            @else { <p class="note"><ui-icon name="minus" [size]="16" /><span>{{ whyNot() }}</span></p> }
          }
          <button class="btn primary block" type="button" [disabled]="!text().trim() || !sys()" (click)="run()"><ui-icon name="zap" [size]="15" /> Alarm gelmiş gibi çalıştır</button>

          @if (last(); as l) {
            <div class="res">
              @if (l.ticket; as t) {
                <b>{{ l.merged ? 'Mevcut kayda eklendi' : 'Kritik kayıt açıldı' }}: {{ t.id }}</b>
                <span class="small">{{ l.merged ? 'Bekleme süresi dolmadığı için yeniden arama yapılmadı.' : call[t.call].label + whom(t.callLog) }}</span>
                <a class="lnk" routerLink="/merkez/kritik" [queryParams]="{ kayit: t.id }">Kaydı aç <ui-icon name="arrowRight" [size]="13" /></a>
              } @else { <b>Kayıt açılmadı</b><span class="small">Alarm, kritik hata kurallarına takılmadı; yalnızca Sistem Alarmları ekranında kalır.</span> }
            </div>
          }
        </div>
      </section>
    </div>

    <ui-drawer [open]="!!edit()" label="Kural" (closed)="edit.set(null)">
      @if (edit(); as r) {
        <header class="dw-head"><h2>{{ r.id ? r.name : 'Yeni kural' }}</h2><p>Gelen alarm bu key ile eşleşirse kritik kayıt açılır ve şirketin çağrı listesi aranır.</p></header>
        <div class="dw-b form">
          <div class="field"><label for="rn">Kural adı</label><input id="rn" class="input" [(ngModel)]="r.name" placeholder="Örnek: ABAP bellek yetersiz"></div>
          <div class="field"><label for="rk">Key değeri</label><input id="rk" class="input mono" [(ngModel)]="r.key" placeholder="Örnek: TSV_TNEW_PAGE_ALLOC_FAILED"></div>
          <div class="kv2">
            <div class="field"><label for="rm">Eşleştirme</label><select id="rm" class="select" [(ngModel)]="r.match"><option value="CONTAINS">Alarm metni key'i içeriyorsa</option><option value="EXACT">Alarm metni key ile aynıysa</option></select></div>
            <div class="field"><label for="re">Ortam</label><select id="re" class="select" [(ngModel)]="r.env"><option value="PRD">Sadece PRD</option><option value="ALL">Tümü (PRD, QAS, DEV)</option></select></div>
            <div class="field"><label for="rc">Müşteri</label><select id="rc" class="select" [(ngModel)]="r.customerId"><option [ngValue]="null">Tüm müşteriler</option>@for (t of org.tenants(); track t.tenant_id) { <option [ngValue]="t.tenant_id">{{ t.short_name }}</option> }</select></div>
            <div class="field"><label for="rw">Yeniden aramadan önce bekleme (dk)</label><input id="rw" class="input" type="number" min="0" [(ngModel)]="r.cooldownMin"></div>
          </div>
          @if (r.env === 'ALL') { <p class="note amber">Test sistemlerindeki hatalar da gece yarısı arama başlatabilir.</p> }
          <div class="row"><button class="btn primary" type="button" [disabled]="!r.name.trim() || !r.key.trim()" (click)="save(r)">Kuralı kaydet</button><button class="btn ghost" type="button" (click)="edit.set(null)">Vazgeç</button><span class="grow"></span>@if (r.id) { <button class="btn out" type="button" (click)="remove(r)">Kuralı sil</button> }</div>
        </div>
      }
    </ui-drawer>
  `,
  styles: [`
    .two { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 18px; align-items: start; } @media (max-width: 1150px) { .two { grid-template-columns: minmax(0, 1fr); } }
    .toolbar h2 { font-family: var(--display); font-size: 16px; font-weight: 700; padding-left: 4px; }
    .key { display: inline-block; max-width: 250px; overflow: hidden; text-overflow: ellipsis; vertical-align: bottom; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; } .chips .pick { font-size: 12px; height: 28px; }
    .res { display: flex; flex-direction: column; gap: 4px; padding: 14px 16px; border-radius: 18px; background: var(--acc-soft); } .res b { font-weight: 600; }
  `],
})
export class RulesPage {
  data = inject(SentinelDataService);
  org = inject(OrgService);
  private crit = inject(CriticalService);
  call = CALL_LABEL;
  samples = ['TSV_TNEW_PAGE_ALLOC_FAILED', 'DBIF_RSQL_SQL_ERROR', 'SAP sunucusu: Yanıt yok', 'Agent: Bağlantı yok'];

  edit = signal<CriticalRule | null>(null);
  cust = signal(this.org.tenants().find(t => t.short_name === 'Bereket Tekstil')?.tenant_id ?? this.org.tenants()[0].tenant_id);
  systems = computed(() => this.org.systems().filter(s => s.tenant_id === this.cust()));
  sidSel = signal('');
  sys = computed(() => this.systems().find(s => s.sid === this.sidSel())?.sid ?? this.systems()[0]?.sid ?? '');
  private env = computed<Env>(() => this.systems().find(s => s.sid === this.sys())?.env ?? 'PRD');
  text = signal('TSV_TNEW_PAGE_ALLOC_FAILED');
  hit = computed(() => (this.text().trim() ? this.crit.match(this.text(), this.env(), this.cust()) : null));
  whyNot = computed(() => {
    const r = this.org.rules().find(x => ruleHits(x, this.text()));
    if (!r) return 'Hiçbir kuralla eşleşmiyor.';
    return !r.active ? `${r.id} eşleşiyor ama kural kapalı.` : r.env === 'PRD' && this.env() !== 'PRD' ? `${r.id} eşleşiyor ama yalnızca PRD için geçerli.` : `${r.id} eşleşiyor ama başka bir müşteriye tanımlı.`;
  });
  last = signal<ReturnType<CriticalService['ingest']> | null>(null);

  run() {
    this.last.set(this.crit.ingest({ customerId: this.cust(), sid: this.sys(), env: this.env(), source: 'Deneme', text: this.text().trim() }));
    const t = this.last()?.ticket;
    if (t) this.org.log(this.data.me(), `Deneme alarmı çalıştırıldı, ${t.id} ${this.last()?.merged ? 'kaydına eklendi' : 'açıldı'}.`);
  }
  whom(log: { consultantId: string | null; phone: string }[]) { const s = log[log.length - 1], c = this.org.consultant(s?.consultantId); return c ? `: ${c.name}, ${s.phone}` : ''; }
  add() { this.edit.set({ id: '', name: '', key: '', match: 'CONTAINS', env: 'PRD', customerId: null, cooldownMin: 30, active: true }); }
  save(r: CriticalRule) {
    this.org.saveRule({ ...r, key: r.key.trim(), cooldownMin: Math.max(0, Number(r.cooldownMin) || 0), id: r.id || 'KR-' + this.org.nextId('KR-', this.org.rules().map(x => x.id)).slice(3).padStart(2, '0') });
    this.org.log(this.data.me(), `${r.name} kuralı ${r.id ? 'güncellendi' : 'eklendi'}.`);
    this.data.notify(`${r.name} kaydedildi.`, 'success', 'Kural kaydedildi');
    this.edit.set(null);
  }
  flip(r: CriticalRule) { this.org.saveRule({ ...r, active: !r.active }); this.org.log(this.data.me(), `${r.id} ${r.name} kuralı ${r.active ? 'kapatıldı' : 'açıldı'}.`); }
  remove(r: CriticalRule) { this.org.removeRule(r.id); this.org.log(this.data.me(), `${r.id} ${r.name} kuralı silindi.`); this.edit.set(null); }
}
