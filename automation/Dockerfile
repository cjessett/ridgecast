FROM node:22-bookworm-slim AS node
FROM python:3.12-slim-bookworm
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
COPY --from=node /usr/local/bin/node /usr/local/bin/node
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 && rm -rf /var/lib/apt/lists/* && node --version
RUN pip install --no-cache-dir "xarray>=2025.9" "zarr>=3.1.3,<4" "obstore>=0.12,<0.13" google-auth requests
COPY job.py weathernext.py ./
COPY weather.js parcel.js /app/src/
COPY derived.js /app/automation/soaring/
COPY publish.mjs /app/automation/cloudflare/
RUN echo '{"type":"module"}' > package.json && node --input-type=module -e 'import "./automation/soaring/derived.js"'
USER 65532:65532
CMD ["python", "-u", "job.py"]
