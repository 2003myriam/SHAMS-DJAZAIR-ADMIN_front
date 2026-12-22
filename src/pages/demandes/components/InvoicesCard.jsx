// Factures d'une demande : état du paiement, reste à payer ; clic = détail (encaissements, avoir, PDF).
import { formatDA } from '@/lib/money'
import { formatDate } from '../pipeline'
import { StateBadge } from '../../factures/InvoiceDialog'

export function InvoicesCard({ invoices, onOpen }) {
  if (!invoices.length) return null
  return (
    <section className="demande-card">
      <h2 className="demande-card__title">Factures</h2>
      <table className="demande-lines">
        <thead>
          <tr><th>N°</th><th>Date</th><th>Échéance</th><th className="text-end">Net à payer (DA)</th><th className="text-end">Reste (DA)</th><th>État</th></tr>
        </thead>
        <tbody>
          {invoices.map((inv) => (
            <tr key={inv._id} className="invoice-row" onClick={() => onOpen(inv._id)}>
              <td className="font-medium whitespace-nowrap">{inv.number}</td>
              <td>{formatDate(inv.issuedAt)}</td>
              <td>{formatDate(inv.dueDate)}</td>
              <td className="text-end whitespace-nowrap">{formatDA(inv.totals.totalDue)}</td>
              <td className="text-end whitespace-nowrap">{inv.status === 'emise' ? formatDA(inv.balance) : '—'}</td>
              <td><StateBadge invoice={inv} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
