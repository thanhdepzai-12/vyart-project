import { Navigate, useLocation, useParams } from 'react-router-dom';

export default function AdminPhotoBoothRoute({ tab = 'frames', mode = null }) {
  const { id } = useParams();
  const { search, hash, state } = useLocation();
  const params = new URLSearchParams(search);
  params.set('view', 'photobooth');
  params.set('tab', tab);
  params.delete('mode');
  params.delete('frameId');
  if (mode) params.set('mode', mode);
  if (mode === 'edit' && id) params.set('frameId', id);

  return <Navigate replace to={{ pathname: '/admin', search: params.toString(), hash }} state={state} />;
}
