import { Router, type IRouter } from "express";
import healthRouter from "./health";
import sessionsRouter from "./sessions";
import dashboardRouter from "./dashboard";
import revisionRouter from "./revision";
import recallRouter from "./recall";

const router: IRouter = Router();

router.use(healthRouter);
router.use(sessionsRouter);
router.use(dashboardRouter);
router.use(revisionRouter);
router.use(recallRouter);

export default router;
