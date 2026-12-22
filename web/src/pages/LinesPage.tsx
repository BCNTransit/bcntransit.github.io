import { t } from '../i18n'

export default function LinesPage() {
  return (
    <section className="page">
      <h1 className="page__title">{t.lines.title}</h1>
      <p className="page__lead">{t.lines.comingSoon}</p>
    </section>
  )
}
