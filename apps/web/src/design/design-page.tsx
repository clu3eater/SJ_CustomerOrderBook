import { findName, itemNames, mg, PAYMENT_METHODS, paise, type Mg, type Paise, type PaymentMethod } from '@jcoms/domain';
import { CircleCheck, CirclePause, CircleX, ClockAlert, IndianRupee, MessageSquarePlus, Pencil, Phone, Undo2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Money, Weight } from '@/components/jcoms/money';
import { MobileInput, MoneyInput, WeightInput } from '@/components/jcoms/number-inputs';
import { BackupNote } from '@/components/jcoms/backup-note';
import { MoneySummary } from '@/components/jcoms/money-summary';
import { LastNote } from '@/components/jcoms/order-note';
import { OrderRows } from '@/components/jcoms/order-rows';
import { PaymentList } from '@/components/jcoms/payment-list';
import { PinPad, StaffTiles } from '@/components/jcoms/pin-pad';
import { RateStrip } from '@/components/jcoms/rate-strip';
import { EmptyState, FilterChips, Note, PageHeader, Section, StatFigure, StatRow } from '@/components/jcoms/layout';
import { LateFlag, StepBar, StepChip } from '@/components/jcoms/steps';
import { ConnectionStatus, OfflineBanner } from '@/components/shell/app-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ChoiceChips } from '@/components/ui/choice-chips';
import { ComboField } from '@/components/ui/combo-field';
import { Confirm } from '@/components/ui/confirm';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { toast } from '@/components/ui/toaster';
import { contrast, parseTokens } from '@/lib/contrast';
import { applyTheme, readTheme, type ThemeChoice } from '@/lib/theme';
import type { RateBoard, RateEntry } from '@/lib/rates';
import tokensCss from '@/styles/tokens.css?raw';

/*
 * Development-only reference: every token and part in every state, in the real app
 * (docs/DESIGN_SYSTEM.md §12). Open http://localhost:5173/#/design. Not in the build.
 * Sample data is made up; "today" is fixed at Friday 11 December 2026.
 */

const TODAY = '2026-12-11';
const tokens = parseTokens(tokensCss);

/** Today's rate board (RATE-2) in its states: up, down, no change and a first rate; not set today; none yet. */
const rate = (rupees: number, unit: RateEntry['unit'], date: string, at = '04:35'): RateEntry => ({
  rate: paise(rupees * 100),
  unit,
  date,
  at: `${date}T${at}:00Z`,
  by: 'Asha',
});
const YESTERDAY = '2026-12-10';
const RATES_SET: RateBoard = {
  today: TODAY,
  metals: [
    { id: 'g24', name: 'Gold 24K', unit: '10g', today: rate(78450, '10g', TODAY), last: rate(78100, '10g', YESTERDAY) },
    { id: 'g22', name: 'Gold 22K', unit: '10g', today: rate(71900, '10g', TODAY), last: rate(71900, '10g', YESTERDAY) },
    { id: 'silver', name: 'Silver', unit: '1kg', today: rate(92000, '1kg', TODAY), last: rate(92500, '1kg', YESTERDAY) },
    { id: 'm5', name: 'Platinum', unit: '1g', today: rate(3150, '1g', TODAY), last: null },
  ],
};
const RATES_NOT_SET: RateBoard = { today: TODAY, metals: RATES_SET.metals.map((m) => ({ ...m, today: null, last: m.last ?? (m.today && { ...m.today, date: YESTERDAY }) })) };
const RATES_NONE: RateBoard = { today: TODAY, metals: RATES_SET.metals.slice(0, 2).map((m) => ({ ...m, today: null, last: null })) };

/** Which ground each token is read on, and the ratio it needs. */
const CHECK: Record<string, [string, number]> = {
  'field-border': ['surface', 3],
  ink: ['surface', 4.5],
  'ink-2': ['surface-2', 4.5],
  brand: ['page', 3],
  'on-brand': ['brand', 4.5],
  'brand-ink': ['surface-2', 4.5],
  mark: ['surface', 3],
  success: ['surface-2', 4.5],
  'on-success': ['success', 4.5],
  warning: ['surface-2', 4.5],
  danger: ['surface-2', 4.5],
  focus: ['page', 3],
  'step-current': ['page', 3],
};

function Ratio({ name, mode }: { name: string; mode: 'light' | 'dark' }) {
  const check = CHECK[name];
  const fg = tokens[name];
  const bg = check && tokens[check[0]];
  if (!check || !fg || !bg) return <span className="text-ink-2">—</span>;
  const ratio = contrast(fg[mode], bg[mode]);
  return (
    <span className={ratio >= check[1] ? 'font-semibold text-success' : 'font-semibold text-danger'}>
      {ratio.toFixed(2)}
      <span className="block text-small font-normal text-ink-2 normal-nums">
        on {check[0]}, needs {check[1]}
      </span>
    </span>
  );
}

const DEMO_ITEMS = itemNames(['Nose pin', 'Toe ring']);
const DEMO_KARIGARS = ['Anil Verma', 'Mahesh', 'Ramesh Soni'];

/** "What" and the karigar: pick from the list or type a new name (D38). Type "kada" or "Suresh". */
function ComboDemo() {
  const [what, setWhat] = useState('Nose pin');
  const [karigar, setKarigar] = useState('');
  return (
    <>
      <Field label="What" hint={what !== '' && !findName(what, DEMO_ITEMS) ? 'New: it joins the list when you save.' : undefined} required>
        {({ id: _, ...c }) => (
          <ComboField {...c} label="What" value={what} names={DEMO_ITEMS} onChange={setWhat} addLabel={(n) => `Add “${n}”`} placeholder="Pick or type…" />
        )}
      </Field>
      <Field label="Karigar (can be set later)" hint={karigar !== '' && !DEMO_KARIGARS.includes(karigar) ? 'New karigar: added to the list when you save.' : undefined}>
        {({ id: _, ...c }) => (
          <ComboField
            {...c}
            label="Karigar"
            value={karigar}
            names={DEMO_KARIGARS}
            onChange={setKarigar}
            addLabel={(n) => `Add karigar “${n}”`}
            noneLabel="Not yet"
            placeholder="Not yet"
          />
        )}
      </Field>
      <Field label="With an error" error="Pick or type what it is" required>
        {({ id: _, ...c }) => <ComboField {...c} label="With an error" value="" names={DEMO_ITEMS} onChange={() => {}} addLabel={(n) => `Add “${n}”`} />}
      </Field>
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Section title={title}>
      <div className="grid content-start gap-3 pt-2">{children}</div>
    </Section>
  );
}

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'Automatic' },
] as const;

const WIDTHS = [1280, 820, 390] as const;

/** Tiles in each state (chosen, locked) and a working PIN pad: 1234 is right, anything else is wrong. */
function SignInDemo() {
  const [chosen, setChosen] = useState<number | null>(2);
  const [error, setError] = useState<string | null>(null);
  const lockedUntil = new Date(Date.now() + 5 * 60_000).toISOString();
  return (
    <div className="grid max-w-[520px] gap-5">
      <StaffTiles
        staff={[
          { id: 1, name: 'Owner' },
          { id: 2, name: 'Asha' },
          { id: 3, name: 'Om Kale', lockedUntil },
        ]}
        chosen={chosen}
        onChoose={setChosen}
      />
      <PinPad
        title="Asha, enter your PIN"
        error={error}
        onCancel={() => setChosen(null)}
        onComplete={async (pin) => {
          const right = pin === '1234';
          setError(right ? null : 'Wrong PIN. 4 tries left.');
          if (right) toast('Signed in as Asha');
          return right;
        }}
      />
    </div>
  );
}

export default function DesignPage() {
  const [theme, setTheme] = useState<ThemeChoice>(readTheme);
  const [amount, setAmount] = useState<Paise | null>(paise(11330050));
  const [weight, setWeight] = useState<Mg | null>(mg(10456));
  const [mobile, setMobile] = useState<string | null>('9820012345');
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [urgent, setUrgent] = useState(true);
  const [filter, setFilter] = useState<'open' | 'late' | 'ready' | 'all'>('open');
  const [confirming, setConfirming] = useState(false);
  const [width, setWidth] = useState<(typeof WIDTHS)[number]>(820);

  return (
    <main className="mx-auto grid max-w-[1240px] gap-12 px-5 py-8 pc:px-8">
      <PageHeader
        title="SJ Order Book design system"
        sub="Every token and part, in the real app. Development only; the written rules are in docs/DESIGN_SYSTEM.md."
        action={
          <ChoiceChips
            aria-label="Theme"
            choices={THEMES}
            value={theme}
            onValueChange={(v) => {
              setTheme(v);
              applyTheme(v);
            }}
          />
        }
      />

      <Section title="Colour" hint="contrast worked out from tokens.css">
        <Table>
          <thead>
            <tr>
              <Th>Token</Th>
              <Th>Swatch</Th>
              <Th>Light</Th>
              <Th>Dark</Th>
              <Th numeric>Contrast, light</Th>
              <Th numeric>Contrast, dark</Th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(tokens).map(([name, pair]) => (
              <Tr key={name}>
                <Td className="font-semibold">{name}</Td>
                <Td>
                  <span className="block size-7 border border-rule" style={{ background: `var(--${name})` }} />
                </Td>
                <Td className="tabular-nums">{pair.light}</Td>
                <Td className="tabular-nums">{pair.dark}</Td>
                <Td numeric>
                  <Ratio name={name} mode="light" />
                </Td>
                <Td numeric>
                  <Ratio name={name} mode="dark" />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Section>

      <Section title="Type" hint="Bricolage Grotesque only">
        <dl className="grid">
          {(
            [
              ['title · 32 / 700', 'text-title', 'Priya Shah'],
              ['figure · 32 / 600', 'text-figure tabular-nums', '₹2,41,450'],
              ['heading · 18 / 600', 'text-heading', 'Hand over to Rakesh Mehta'],
              ['body · 15 / 400', 'text-body', 'Ring · Gold 22K · 6.250 g · size 14. Matte finish.'],
              ['input · 16 / 400', 'text-input tabular-nums', '98201 44310'],
              ['label · 13 / 600', 'text-label', 'Due today or tomorrow'],
              ['small · 13 / 500', 'text-small text-ink-2', 'Wed 2 Dec, 11:20 · Asha'],
            ] as const
          ).map(([name, cls, sample]) => (
            <div key={name} className="grid gap-1 border-b border-rule py-3 tablet:grid-cols-[10rem_1fr] tablet:items-baseline">
              <dt className="text-small font-normal text-ink-2">{name}</dt>
              <dd className={cls}>{sample}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <div className="grid gap-10 tablet:grid-cols-2 pc:grid-cols-3">
        <Part title="Buttons">
          <div className="flex flex-wrap gap-2.5">
            <Button variant="primary">
              <IndianRupee aria-hidden />
              Save payment
            </Button>
            <Button>Back one step</Button>
            <Button variant="quiet">
              <Pencil aria-hidden />
              Edit
            </Button>
            <Button variant="danger">
              <CircleX aria-hidden />
              Cancel order
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="primary" size="big">
              Save order
            </Button>
            <Button variant="primary" busy>
              Save payment
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="primary" disabled aria-describedby="why-off">
              Save payment
            </Button>
            <span id="why-off" className="text-small font-normal text-ink-2">
              Can't reach the shop PC
            </span>
          </div>
        </Part>

        <Part title="Money and weight inputs">
          <MoneyInput label="Amount" value={amount} onValueChange={setAmount} />
          <WeightInput label="Weight in grams" value={weight} onValueChange={setWeight} />
          <p className="text-small font-normal text-ink-2">
            Read as {amount === null ? 'nothing' : <Money value={amount} />} and{' '}
            {weight === null ? 'nothing' : <Weight value={weight} />}. Type 12,50.5.0 and leave the field to see the
            error.
          </p>
        </Part>

        <Part title="Mobile, select, checkbox">
          <MobileInput
            label="Mobile"
            value={mobile}
            onValueChange={setMobile}
            hint={mobile === '9820012345' ? 'Priya Shah · owes ₹18,400' : undefined}
          />
          <Field label="Metal">
            {(control) => (
              <Select {...control} defaultValue="g22">
                <option value="g24">Gold 24K</option>
                <option value="g22">Gold 22K</option>
                <option value="g18">Gold 18K</option>
                <option value="silver">Silver</option>
              </Select>
            )}
          </Field>
          <Checkbox label="Urgent" checked={urgent} onCheckedChange={(v) => setUrgent(v === true)} />
        </Part>

        <Part title="Pick or type a name (What, karigar)">
          <ComboDemo />
        </Part>

        <Part title="Choice chips">
          <span id="paid-by" className="text-label text-ink-2">
            Advance paid by
          </span>
          <ChoiceChips aria-labelledby="paid-by" choices={PAYMENT_METHODS.map((m) => ({ value: m.id, label: m.label }))} value={method} onValueChange={setMethod} />
        </Part>

        <Part title="Step chips and Late">
          <div className="flex flex-wrap gap-2">
            {(['booked', 'with_karigar', 'ready', 'delivered', 'on_hold', 'cancelled'] as const).map((s) => (
              <StepChip key={s} status={s} />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StepChip status="with_karigar" />
            <LateFlag status="with_karigar" deliveryDate="2026-12-09" today={TODAY} />
          </div>
        </Part>

        <Part title="Step bar">
          <StepBar state={{ status: 'with_karigar', previousStep: null }} notes={{ booked: 'Sat 28 Nov', with_karigar: 'Wed 2 Dec · Ramesh' }} />
          <StepBar state={{ status: 'on_hold', previousStep: 'with_karigar' }} notes={{ booked: 'Sat 28 Nov', with_karigar: 'Wed 2 Dec · Ramesh' }} />
          <StepBar state={{ status: 'delivered', previousStep: null }} />
        </Part>

        <Part title="Big figures">
          <StatRow>
            <StatFigure label="Late" value={2} tone="danger" href="#/design" />
            <StatFigure label="Money due on 7 orders" value={<Money value={paise(24145000)} />} />
          </StatRow>
        </Part>

        <Part title="Today's rate: set (up, no change, down, first rate), not set today, none yet, offline">
          <div className="grid gap-8">
            <RateStrip board={RATES_SET} />
            <RateStrip board={RATES_NOT_SET} />
            <RateStrip board={RATES_NONE} />
            <RateStrip board={RATES_SET} offline />
          </div>
        </Part>

        <Part title="Backup line (owner, Today and Settings)">
          <BackupNote line={{ ok: true, text: 'Backups OK, last copy Sun 13 Dec, 15:02' }} />
          <BackupNote line={{ ok: false, text: 'No backup since Sun 13 Dec, 13:02. Tell the developer.' }} />
        </Part>

        <Part title="Money summary">
          <MoneySummary total={paise(6240000)} paid={paise(4400000)} />
          <MoneySummary total={paise(10000000)} paid={paise(3000000)} urd={paise(2000000)} />
          <MoneySummary totalLabel="Cancelled order" total={paise(0)} paid={paise(500000)} cancelled />
          <MoneySummary totalLabel="Cancelled order" total={paise(0)} paid={paise(0)} cancelled />
          <MoneySummary totalLabel="Final amount" total={paise(1800)} paid={paise(1800)} />
          <MoneySummary total={paise(0)} paid={paise(800000)} />
          <MoneySummary total={paise(3000000)} paid={paise(3200000)} />
          <MoneySummary totalLabel="Final amount" total={paise(3000000)} paid={paise(3200000)} settled />
        </Part>

        <Part title="Order rows: as listed, ready (the mobile to call, the newest note), money due">
          {(['default', 'ready', 'due'] as const).map((mode) => (
            <OrderRows
              key={mode}
              mode={mode}
              today="2026-12-12"
              empty="Nothing late."
              orders={[
                { orderNo: 1042, status: 'with_karigar', deliveryDate: '2026-12-09', urgent: true, customer: 'Priya Shah', mobile: '9820012345', items: 'Ring', karigar: 'Ramesh', due: paise(2200000), lastNote: null },
                {
                  orderNo: 1047,
                  status: 'ready',
                  deliveryDate: '2026-12-12',
                  urgent: false,
                  customer: 'Rakesh Mehta',
                  mobile: '9820144310',
                  items: 'Chain + 1 more',
                  karigar: 'Anil',
                  due: paise(4215000),
                  lastNote: { text: 'Will bring the old chain', comingOn: '2026-12-14', at: '2026-12-12T06:10:00Z' },
                },
                {
                  orderNo: 1039,
                  status: 'ready',
                  deliveryDate: '2026-12-05',
                  urgent: false,
                  customer: 'Meena Joshi',
                  mobile: '9822011122',
                  items: 'Earrings',
                  karigar: 'Ramesh',
                  due: paise(0),
                  lastNote: { text: 'No answer', comingOn: '2026-12-10', at: '2026-12-08T11:30:00Z' },
                },
              ]}
            />
          ))}
          <OrderRows orders={[]} today="2026-12-12" empty="Nothing late." />
        </Part>

        <Part title="Payments (the owner sees Undo)">
          <PaymentList
            today="2026-12-12"
            onUndo={(p) => toast(`Undo the payment ${p.id}?`)}
            payments={[
              { id: 1, amount: paise(4000000), method: 'upi', reference: '4417', receivedOn: '2026-11-28', reverses: null, undone: false, beforeGoLive: true, at: '2026-11-28T12:12:00Z', by: 'Asha' },
              { id: 6, amount: paise(2000000), method: 'old_gold', reference: '', receivedOn: '2026-11-28', reverses: null, undone: false, beforeGoLive: false, at: '2026-11-28T12:13:00Z', by: 'Asha' },
              { id: 2, amount: paise(500000), method: 'cash', reference: '', receivedOn: '2026-12-02', reverses: null, undone: true, beforeGoLive: false, at: '2026-12-02T05:35:00Z', by: 'Ravi' },
              { id: 3, amount: paise(-500000), method: 'cash', reference: '', receivedOn: '2026-12-02', reverses: 2, undone: false, beforeGoLive: false, at: '2026-12-02T10:40:00Z', by: 'Owner' },
              { id: 4, amount: paise(400000), method: 'cash', reference: '', receivedOn: '2026-12-02', reverses: null, undone: false, beforeGoLive: false, at: '2026-12-02T05:36:00Z', by: 'Ravi' },
              { id: 5, amount: paise(-200000), method: 'cash', reference: '', receivedOn: '2026-12-12', reverses: null, undone: false, beforeGoLive: false, at: '2026-12-12T06:00:00Z', by: 'Owner' },
            ]}
          />
        </Part>

        <Part title="Notes (with Note the call, and the newest call note), filters, empty list">
          <Note
            icon={Phone}
            action={
              <Button onClick={() => toast('Note the call')}>
                <MessageSquarePlus aria-hidden strokeWidth={1.5} />
                Note the call
              </Button>
            }
          >
            Call Rakesh on 98201 44310 to collect.
          </Note>
          <LastNote note={{ text: 'Will bring the old chain', comingOn: '2026-12-14', at: '2026-12-12T06:10:00Z', by: 'Asha' }} today="2026-12-12" />
          <LastNote note={{ text: 'No answer', comingOn: '2026-12-10', at: '2026-12-08T11:30:00Z', by: 'Kiran' }} today="2026-12-12" />
          <Note icon={CirclePause} tone="warning">
            On hold at With karigar. Tap Resume to carry on.
          </Note>
          <Note icon={ClockAlert} tone="danger">
            Late: it was due on Wed 9 Dec.
          </Note>
          <FilterChips
            label="Show orders"
            value={filter}
            onValueChange={setFilter}
            filters={[
              { value: 'open', label: 'Open', count: 8 },
              { value: 'late', label: 'Late', count: 2 },
              { value: 'ready', label: 'Ready', count: 2 },
              { value: 'all', label: 'All', count: 10 },
            ]}
          />
          <EmptyState>Nothing late.</EmptyState>
        </Part>

        <Part title="Dialog, confirm, toast">
          <div className="flex flex-wrap gap-2.5">
            <Dialog>
              <DialogTrigger asChild>
                <Button>Open a dialog</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogTitle>Add payment</DialogTitle>
                <DialogDescription>Priya Shah · order {'#'}1042 · due ₹18,400</DialogDescription>
                <MoneyInput label="Amount" value={null} onValueChange={() => undefined} />
                <DialogFooter>
                  <Button variant="primary">Save payment</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Button variant="danger" onClick={() => setConfirming(true)}>
              <CircleX aria-hidden />
              Cancel order
            </Button>
            <Button onClick={() => toast('Payment saved', { icon: <CircleCheck aria-hidden /> })}>Show a toast</Button>
          </div>
          <Confirm
            open={confirming}
            onOpenChange={setConfirming}
            title="Cancel this order?"
            description='Payments stay on record. If you give money back, add it under Money as "Money back".'
            confirmLabel="Yes, cancel it"
            keepLabel="Keep the order"
            danger
            onConfirm={() => toast('Order cancelled', { icon: <Undo2 aria-hidden /> })}
          />
        </Part>

        <Part title="Sign in: name tiles and PIN pad">
          <SignInDemo />
        </Part>

        <Part title="Connection">
          <div className="flex flex-wrap gap-4">
            <ConnectionStatus connection="connected" />
            <ConnectionStatus connection="offline" />
          </div>
          <OfflineBanner />
        </Part>
      </div>

      <Section
        title="The frame at three widths"
        hint="PC, iPad upright, phone"
        action={
          <ChoiceChips
            aria-label="Width"
            choices={WIDTHS.map((w) => ({ value: String(w) as `${typeof w}`, label: `${w} px` }))}
            value={String(width) as `${typeof width}`}
            onValueChange={(v) => setWidth(Number(v) as (typeof WIDTHS)[number])}
          />
        }
      >
        <div className="overflow-x-auto pt-3">
          <iframe title={`The app at ${width} px`} src="/#today" width={width} height={640} className="block border border-field" />
        </div>
      </Section>
    </main>
  );
}
