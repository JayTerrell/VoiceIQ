import { Router, type IRouter } from "express";
import healthRouter from "./health";
import workspaceRouter from "./workspace";
import meRouter from "./me";

const router: IRouter = Router();

router.use(healthRouter);
router.use(workspaceRouter);
router.use(meRouter);

export default router;
