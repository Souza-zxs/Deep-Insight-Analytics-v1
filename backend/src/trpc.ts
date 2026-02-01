/**
 * Configuração Base do tRPC
 * 
 * Define o contexto e procedures base para todos os routers
 * 
 * tRPC fornece type-safety end-to-end entre servidor e cliente
 */

import { initTRPC } from "@trpc/server";
import { ZodError } from "zod";

/**
 * Interface do Contexto tRPC
 * 
 * Pode ser estendida com informações de autenticação, etc
 */
export interface Context {
  // Adicionar propriedades do contexto aqui
  // Exemplo: user, db, etc
}

/**
 * Cria o contexto para cada requisição
 * 
 * @returns Objeto de contexto
 */
export const createContext = async (): Promise<Context> => {
  // Aqui você pode adicionar lógica de autenticação, etc
  return {};
};

/**
 * Inicializa tRPC com o contexto
 */
const t = initTRPC.context<Context>().create({
  // Configuração de tratamento de erros
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

/**
 * Procedure pública
 * 
 * Pode ser chamada sem autenticação
 * Use para endpoints públicos
 */
export const publicProcedure = t.procedure;

/**
 * Router base
 * 
 * Use para criar novos routers
 */
export const router = t.router;

/**
 * Middleware para logging
 * 
 * Registra todas as chamadas de procedure
 */
export const loggerMiddleware = t.middleware(async ({ path, type, next }) => {
  const start = Date.now();
  const result = await next();
  const duration = Date.now() - start;

  console.log(`[tRPC] ${type} ${path} - ${duration}ms`);

  return result;
});

/**
 * Procedure com logging
 * 
 * Todas as chamadas são registradas
 */
export const loggedProcedure = publicProcedure.use(loggerMiddleware);
