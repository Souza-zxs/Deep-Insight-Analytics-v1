/**
 * Servidor Express com tRPC
 * 
 * Inicia o servidor HTTP e configura as rotas tRPC
 * 
 * Endpoints disponíveis:
 * - POST /api/trpc/products.ingest - Ingerir dados
 * - GET /api/trpc/products.list - Listar produtos
 * - GET /api/trpc/products.detail - Detalhes do produto
 * - GET /api/trpc/products.history - Histórico de preços
 * - GET /api/trpc/products.analyze - Análise completa
 * - GET /api/trpc/products.stats - Estatísticas gerais
 */

import express from "express";
import { createHTTPHandler } from "@trpc/server/adapters/express";
import { productsRouter } from "./routers/products";
import { createContext, router } from "./trpc";

/**
 * Cria o app router principal
 * 
 * Agrupa todos os routers da aplicação
 */
const appRouter = router({
  products: productsRouter,
});

/**
 * Tipo do router para uso no cliente
 */
export type AppRouter = typeof appRouter;

/**
 * Cria a aplicação Express
 */
const app = express();

/**
 * Middleware para parsing de JSON
 */
app.use(express.json());

/**
 * Middleware para logging de requisições
 */
app.use((req, res, next) => {
  console.log(`[HTTP] ${req.method} ${req.path}`);
  next();
});

/**
 * Rota de health check
 * 
 * Verifica se o servidor está rodando
 */
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

/**
 * Rota de informações do servidor
 */
app.get("/info", (req, res) => {
  res.json({
    name: "Deep Insight",
    version: "1.0.0",
    description: "Plataforma de análise de produtos TikTok Shop",
    endpoints: {
      health: "GET /health",
      info: "GET /info",
      trpc: "POST /api/trpc",
    },
  });
});

/**
 * Handler tRPC
 * 
 * Processa todas as requisições para /api/trpc
 */
app.use(
  "/api/trpc",
  createHTTPHandler({
    router: appRouter,
    createContext,
  })
);

/**
 * Rota 404
 */
app.use((req, res) => {
  res.status(404).json({
    error: "Rota não encontrada",
    path: req.path,
  });
});

/**
 * Middleware de tratamento de erros
 */
app.use(
  (
    err: any,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    console.error("[ERROR]", err);

    res.status(500).json({
      error: "Erro interno do servidor",
      message: process.env.NODE_ENV === "development" ? err.message : undefined,
    });
  }
);

/**
 * Inicia o servidor
 */
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`[Server] Deep Insight rodando em http://localhost:${PORT}`);
  console.log(`[Server] Health check: http://localhost:${PORT}/health`);
  console.log(`[Server] Informações: http://localhost:${PORT}/info`);
  console.log(`[Server] tRPC API: http://localhost:${PORT}/api/trpc`);
});

/**
 * Tratamento de erros não capturados
 */
process.on("unhandledRejection", (reason, promise) => {
  console.error("[UNHANDLED REJECTION]", reason);
});

process.on("uncaughtException", (error) => {
  console.error("[UNCAUGHT EXCEPTION]", error);
  process.exit(1);
});
