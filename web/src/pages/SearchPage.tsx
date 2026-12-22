import { t } from '../i18n'

export default function SearchPage() {
  return (
    <section className="page">
      <h1 className="page__title">{t.search.title}</h1>
      <p className="page__lead">{t.search.hint}</p>
    </section>
  )
}
