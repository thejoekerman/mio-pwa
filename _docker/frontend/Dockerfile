FROM node:24-alpine

# npm is bundled with the node base image and floats with the node:24-alpine
# tag; silence its update notifier so CI output stays clean.
ENV npm_config_update_notifier=false

RUN apk add --no-cache git zip

WORKDIR /app

EXPOSE 5173 4173

CMD ["sleep", "infinity"]
