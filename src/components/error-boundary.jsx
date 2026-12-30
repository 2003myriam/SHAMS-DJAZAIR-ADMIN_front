// Une page qui plante affiche ce message (avec la référence à donner) au lieu d'un écran blanc.
import { Component } from 'react'
import { Button } from '@/components/ui/button'
import { reportError } from '@/lib/errorReport'

export class ErrorBoundary extends Component {
  state = { failed: false, reference: null }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error) {
    reportError(error).then((reference) => this.setState({ reference }))
  }
  // autre page ouverte : on réessaie (sans recharger les pages qui fonctionnent)
  componentDidUpdate(previous) {
    if (this.state.failed && previous.page !== this.props.page) this.setState({ failed: false, reference: null })
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className='flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center' role='alert'>
        <h1 className='text-xl font-semibold'>Cette page a rencontré un problème</h1>
        <p className='max-w-md text-sm text-muted-foreground'>
          {this.state.reference
            ? <>L'erreur a été signalée. Référence à donner à l'administrateur : <strong className='text-foreground'>{this.state.reference}</strong></>
            : "Rechargez la page. Si le problème continue, prévenez l'administrateur."}
        </p>
        <div className='flex gap-2'>
          <Button variant='outline' onClick={() => window.location.assign('/')}>Retour à Ma journée</Button>
          <Button onClick={() => window.location.reload()}>Recharger la page</Button>
        </div>
      </div>
    )
  }
}
