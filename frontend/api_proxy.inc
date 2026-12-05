# Docker's DNS is asked again every few seconds, so new backend copies receive traffic.
resolver 127.0.0.11 valid=5s ipv6=off;
set $backend_host backend;
proxy_pass http://$backend_host:8000;
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
