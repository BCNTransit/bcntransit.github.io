import { Link } from 'react-router'
import { t } from '../i18n'
import { paths } from '../routes'

export default function NotFoundPage() {
  return (
    <section className="page">
      <h1 className="page__title">{t.notFound.title}</h1>
      <p className="page__lead">
        <Link to={paths.map}>{t.notFound.backHome}</Link>
      </p>
    </section>
  )
}
