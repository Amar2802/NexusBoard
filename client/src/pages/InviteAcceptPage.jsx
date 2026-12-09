import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { RaisedCard } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Skeleton } from '../components/common/Feedback';

export default function InviteAcceptPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [status, setStatus] = useState('joining');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    api
      .post(`/workspaces/invites/${token}/accept`)
      .then((res) => {
        if (!active) return;
        const ws = res.data.data.workspace;
        addToast({ title: `Joined "${ws.name}"`, type: 'success' });
        navigate(`/workspaces/${ws._id}`, { replace: true });
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setErrorMsg(getApiErrorMessage(err, 'Invite link is invalid or has expired'));
      });
    return () => {
      active = false;
    };
  }, [token, navigate, addToast]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <RaisedCard className="max-w-md w-full text-center space-y-4">
        {status === 'joining' ? (
          <>
            <h1 className="text-lg font-bold text-text-primary">Joining Workspace...</h1>
            <Skeleton className="h-4 w-3/4 mx-auto" />
          </>
        ) : (
          <>
            <h1 className="text-lg font-bold text-danger">Invite Error</h1>
            <p className="text-xs text-text-secondary">{errorMsg}</p>
            <Button onClick={() => navigate('/workspaces')}>Go to Workspaces</Button>
          </>
        )}
      </RaisedCard>
    </div>
  );
}
