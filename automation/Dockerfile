FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
RUN pip install --no-cache-dir "xarray>=2025.9" "zarr>=3.1.3,<4" "obstore>=0.12,<0.13" google-auth requests
COPY job.py weathernext.py ./
USER 65532:65532
CMD ["python", "-u", "job.py"]
