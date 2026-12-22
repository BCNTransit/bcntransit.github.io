import { t } from '../i18n'

export default function PlannerPage() {
  return (
    <section className="page">
      <h1 className="page__title">{t.planner.title}</h1>
      <p className="page__lead">{t.planner.disclaimer}</p>
    </section>
  )
}
