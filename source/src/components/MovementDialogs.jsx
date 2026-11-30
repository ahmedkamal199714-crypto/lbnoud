import MovementForm from './MovementForm'
import { Sheet, ConfirmDelete } from './ui'
import { saveMovement, removeMovement, addMovement, TYPES, DIST, BEARERS } from '../ledger'
import { fmt, CURRENCY } from '../format'

// adding: null | { type } ; editing / deleting: normalized row or null
export default function MovementDialogs({ adding, setAdding, editing, setEditing, deleting, setDeleting, onSaved }) {
  return (
    <>
      {adding && (
        <Sheet title="تسجيل حركة جديدة" onClose={() => setAdding(null)}>
          <MovementForm
            initial={adding}
            onSubmit={async (data) => { await addMovement(data); setAdding(null); onSaved?.() }}
            onCancel={() => setAdding(null)}
          />
        </Sheet>
      )}
      {editing && (
        <Sheet title="تعديل الحركة" onClose={() => setEditing(null)}>
          <MovementForm
            initial={editing}
            lockType={editing.legacy}
            submitLabel="حفظ التعديل"
            onSubmit={async (data) => { await saveMovement(editing, data); setEditing(null) }}
            onCancel={() => setEditing(null)}
          />
        </Sheet>
      )}
      {deleting && (
        <ConfirmDelete
          lines={[
            `${TYPES[deleting.type]?.label}${deleting.legacy ? ' (قديم)' : ''} — ${deleting.date}`,
            `المبلغ: ${fmt(deleting.amount)} ${CURRENCY}`,
            deleting.type === 'transfer' ? DIST.filter((d) => deleting[d.key]).map((d) => `${d.label} ${fmt(deleting[d.key])}`).join(' · ') : '',
            deleting.type === 'expense' ? `يتحمله: ${BEARERS[deleting.bearer] || ''}` : '',
            deleting.notes ? `الوصف: ${deleting.notes}` : '',
            deleting.ref ? `الرقم المرجعي: ${deleting.ref}` : '',
          ]}
          onConfirm={() => removeMovement(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}
