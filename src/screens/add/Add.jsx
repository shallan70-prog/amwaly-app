import React, { useState } from 'react'
import { api } from '../../api.js'
import { useCachedLoader } from '../../useCachedLoader.js'
import { applyWriteResult } from '../../cache.js'
import AddHub, { ITEMS } from './AddHub.jsx'
import { OptionsGate } from './ui.jsx'
import TransactionForm from './TransactionForm.jsx'
import InvestmentForm from './InvestmentForm.jsx'
import TradeForm from './TradeForm.jsx'
import CloseTradeForm from './CloseTradeForm.jsx'
import ZakatForm from './ZakatForm.jsx'
import EntryPlanForm from './EntryPlanForm.jsx'
import DebtForm from './DebtForm.jsx'

const FORMS = {
  transaction: TransactionForm,
  investment: InvestmentForm,
  trade: TradeForm,
  closeTrade: CloseTradeForm,
  zakat: ZakatForm,
  entryPlan: EntryPlanForm,
  debt: DebtForm
}

// The hub needs no data, so it shows at once; the form's choices load meanwhile and
// only the chosen form waits for them.
export default function Add({ onClose, onSaved, showToast }) {
  const [view, setView] = useState('hub')
  const options = useCachedLoader('formOptions', () => api.formOptions())

  const Form = FORMS[view]
  const onBack = () => setView('hub')
  const onDone = (res) => { applyWriteResult(res, ['portfolio', 'zakat', 'history']); showToast('تم الحفظ ✓'); onSaved() }
  const item = ITEMS.find((it) => it.id === view)

  return (
    <div className="app">
      {!Form && <AddHub onPick={setView} onClose={onClose} />}
      {Form && (
        <OptionsGate options={options} title={item ? item.title : ''} onBack={onBack}>
          {(opts) => <Form opts={opts} onBack={onBack} onDone={onDone} />}
        </OptionsGate>
      )}
    </div>
  )
}
