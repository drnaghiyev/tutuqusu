FROM python:3.13-alpine
WORKDIR /app
COPY app.py .
RUN adduser -D app && mkdir /data && chown app /data
USER app
VOLUME /data
EXPOSE 8080
CMD ["python", "-u", "app.py"]
