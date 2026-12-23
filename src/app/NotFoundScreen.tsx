// Unknown URL, and the state any screen renders for an unknown id
// (e.g. /words/no-such-word): `if (!word) return <NotFoundScreen />;`

import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { to } from './paths';

export function NotFoundScreen() {
  const { t } = useTranslation();
  return (
    <>
      <h1>{t('notFound.title')}</h1>
      <p>{t('notFound.body')}</p>
      <p>
        <Link to={to.today()}>{t('notFound.backToToday')}</Link>
      </p>
    </>
  );
}
