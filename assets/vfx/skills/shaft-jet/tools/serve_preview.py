"""Local asset preview server with byte-range support for video seeking."""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import re,os
ROOT=Path(__file__).resolve().parents[5]
assert (ROOT/'index.html').is_file()
class PreviewHandler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
 def send_head(self):
  self.byte_range=None
  path=Path(self.translate_path(self.path))
  if not path.is_file():return super().send_head()
  f=path.open('rb');size=os.fstat(f.fileno()).st_size
  header=self.headers.get('Range');match=re.fullmatch(r'bytes=(\d+)-(\d*)',header or '')
  if match:
   start=int(match[1]);end=min(size-1,int(match[2]) if match[2] else size-1)
   if start>=size or end<start:f.close();self.send_error(416);return None
   self.send_response(206);self.send_header('Content-Range',f'bytes {start}-{end}/{size}');self.send_header('Content-Length',str(end-start+1));f.seek(start);self.byte_range=end-start+1
  else:self.send_response(200);self.send_header('Content-Length',str(size))
  self.send_header('Content-Type',self.guess_type(str(path)));self.send_header('Accept-Ranges','bytes');self.send_header('Cache-Control','no-cache');self.end_headers();return f
 def copyfile(self,source,output):
  if self.byte_range is None:return super().copyfile(source,output)
  remain=self.byte_range
  while remain:
   chunk=source.read(min(remain,65536))
   if not chunk:break
   output.write(chunk);remain-=len(chunk)
if __name__=='__main__':
 print('Asset preview: http://127.0.0.1:8006',flush=True)
 ThreadingHTTPServer(('127.0.0.1',8006),PreviewHandler).serve_forever()
