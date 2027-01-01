import { useId, useState, type InputHTMLAttributes } from 'react'
import { useLanguage } from './localization'
import { Asset, Icon, Label, field } from './ui'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'id'> & {
  label: string
  login?: boolean
}

export function PasswordField({ label, login, ...props }: Props) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const fr = useLanguage() === 'fr'
  const action = visible
    ? (fr ? 'Masquer le mot de passe' : 'Hide password')
    : (fr ? 'Afficher le mot de passe' : 'Show password')
  return <div className="relative min-w-0">
    <Label title={label}>
      <span className="relative block">
        {login && <Asset file="0457a0d107d0e8c8.svg" className="pointer-events-none absolute left-2 top-1/2 size-6 -translate-y-1/2" />}
        <input {...props} id={id} type={visible ? 'text' : 'password'} className={field + ' pr-12' + (login ? ' bg-canvas pl-10' : '')} />
      </span>
    </Label>
    <button type="button" aria-label={action} title={action} aria-controls={id}
      className="absolute bottom-0 right-0 grid size-11 place-items-center text-muted hover:text-ink"
      onClick={() => setVisible(value => !value)}>
      <Icon name={visible ? 'eye-off-line' : 'eye-line'} />
    </button>
  </div>
}
