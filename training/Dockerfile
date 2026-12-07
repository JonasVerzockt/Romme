# Training of the expert level (experimental). Build from the repository root:
#   docker build -f training/Dockerfile -t romme-training .
# Usually started with training/docker-compose.yml (no network, limited CPU and memory).
# Not part of the app or the server image; see training/README.md.

FROM node:24-trixie-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
# Node part: the game engine and esbuild for the training scripts (built again at each run,
# which needs no network).
RUN npm ci --no-audit --no-fund
# Python part: PyTorch and NumPy for the CPU only.
RUN python3 -m venv /opt/venv \
 && /opt/venv/bin/pip install --no-cache-dir -r training/requirements.txt \
      --index-url https://download.pytorch.org/whl/cpu --extra-index-url https://pypi.org/simple
ENV PYTHON=/opt/venv/bin/python
VOLUME /app/training/data
ENTRYPOINT ["./training/cycle.sh"]
# Generation, processes, games per process, ms per decision, deals in the duel
CMD ["0", "8", "100", "80", "100"]
