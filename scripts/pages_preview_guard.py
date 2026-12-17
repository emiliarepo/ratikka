"""Read-only preview safety check. Use only in the explicitly run private CI lane."""
import json
import os
import re
import sys
import urllib.request

PREVIEW_BRANCH='ratikka-metro16-qualification'

def require(ok, message):
    if not ok:
        raise ValueError(message)

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

def verify_preview_project(account, project, token, open_url=None):
    require(re.fullmatch(r'[a-f0-9]{32}',account or '') and re.fullmatch(r'[a-z0-9][a-z0-9-]{0,62}',project or '')
            and token and '\n' not in token and '\r' not in token,'Missing/invalid configured preview credentials')
    target=f'https://api.cloudflare.com/client/v4/accounts/{account}/pages/projects/{project}'
    request=urllib.request.Request(target,headers={'Authorization':'Bearer '+token,'Accept':'application/json'},method='GET')
    invoke=open_url or urllib.request.build_opener(NoRedirect()).open
    with invoke(request,timeout=20) as response:
        require(response.status==200 and response.url==target,'Unexpected Cloudflare project configuration response')
        raw=response.read(1_000_001)
        require(len(raw)<=1_000_000,'Cloudflare project metadata exceeds limit')
        cfg=json.loads(raw)
    require(cfg.get('success') is True and isinstance(cfg.get('result'),dict),'Cloudflare project validation failed')
    p=cfg['result']
    require(p.get('name')==project and p.get('production_branch')=='main' and p['production_branch']!=PREVIEW_BRANCH,
            'Cannot prove preview branch differs from live main production')
    env=p.get('deployment_configs') or {}
    record=lambda lane:((env.get(lane) or {}).get('r2_buckets') or {}).get('CITY_BUCKET') or {}
    older,new=(record(x) for x in ('production','preview'))
    require(isinstance(older.get('name'),str) and older['name'] and older['name']==new.get('name') and
            older.get('jurisdiction','default')==new.get('jurisdiction','default'),
            'Preview CITY_BUCKET missing or not the same production bucket; no deployment attempted')
    return True

if __name__=='__main__':
    try:verify_preview_project(os.environ.get('CF_ACCT'),os.environ.get('CF_PAGES_PROJECT'),os.environ.get('CF_TOKEN'))
    except (ValueError,OSError) as exc:
        # Never echo credential values or remote error payloads.
        print(str(exc) if isinstance(exc,ValueError) else 'Could not verify Cloudflare project/bucket binding',file=sys.stderr)
        raise SystemExit(1)
    print('Preview-only branch and identical CITY_BUCKET binding verified')
