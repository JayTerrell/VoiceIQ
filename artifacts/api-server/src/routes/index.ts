import { Router, type IRouter } from "express";
import healthRouter from "./health";
import workspaceRouter from "./workspace";
import meRouter from "./me";
import backgroundRouter from "./background";
import storageRouter from "./storage";
import capturesRouter from "./captures";
import draftsRouter from "./drafts";
import planRouter from "./plan";
import seriesRouter from "./series";

const router: IRouter = Router();

router.use(healthRouter);
router.use(workspaceRouter);
router.use(meRouter);
router.use(backgroundRouter);
router.use(storageRouter);
router.use(capturesRouter);
router.use(draftsRouter);
router.use(planRouter);
router.use(seriesRouter);

export default router;
