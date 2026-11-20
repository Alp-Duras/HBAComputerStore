import type { Request, Response } from 'express';
import type {
  ChangeEmailRequest,
  ChangePasswordRequest,
  CreateAddressRequest,
  CreatePaymentMethodRequest,
  UpdateAddressRequest,
  UpdatePaymentMethodRequest,
  UpdateProfileRequest,
} from '@bha/shared';
import { getUser, setSessionCookie } from '../../middleware/session';
import { inputOf } from '../../middleware/validate';
import type { AccountService } from './account-service';

function send(res: Response, data: unknown, status = 200): void {
  res.status(status).set('Cache-Control', 'no-store').json({ data });
}

/** HTTP in/out for `/api/account/*` (API.md §5.3). The user always comes from the session. */
export class AccountController {
  constructor(
    private readonly service: AccountService,
    private readonly cookies: { secure: boolean; ttlDays: number },
  ) {}

  get = (req: Request, res: Response) => {
    send(res, this.service.getAccount(getUser(req).id));
  };

  updateProfile = (req: Request, res: Response) => {
    send(res, {
      user: this.service.updateProfile(getUser(req).id, inputOf<UpdateProfileRequest>(res, 'body')),
    });
  };

  changeEmail = async (req: Request, res: Response) => {
    const user = await this.service.changeEmail(
      getUser(req).id,
      inputOf<ChangeEmailRequest>(res, 'body'),
    );
    send(res, { user });
  };

  changePassword = async (req: Request, res: Response) => {
    const token = await this.service.changePassword(
      getUser(req).id,
      inputOf<ChangePasswordRequest>(res, 'body'),
    );
    setSessionCookie(res, token, this.cookies);
    res.status(204).end();
  };

  listAddresses = (req: Request, res: Response) => {
    send(res, this.service.listAddresses(getUser(req).id));
  };

  createAddress = (req: Request, res: Response) => {
    send(
      res,
      this.service.createAddress(getUser(req).id, inputOf<CreateAddressRequest>(res, 'body')),
      201,
    );
  };

  updateAddress = (req: Request, res: Response) => {
    const { addressId } = inputOf<{ addressId: number }>(res, 'params');
    send(
      res,
      this.service.updateAddress(
        getUser(req).id,
        addressId,
        inputOf<UpdateAddressRequest>(res, 'body'),
      ),
    );
  };

  deleteAddress = (req: Request, res: Response) => {
    const { addressId } = inputOf<{ addressId: number }>(res, 'params');
    this.service.deleteAddress(getUser(req).id, addressId);
    res.status(204).end();
  };

  listPaymentMethods = (req: Request, res: Response) => {
    send(res, this.service.listPaymentMethods(getUser(req).id));
  };

  createPaymentMethod = (req: Request, res: Response) => {
    send(
      res,
      this.service.createPaymentMethod(
        getUser(req).id,
        inputOf<CreatePaymentMethodRequest>(res, 'body'),
      ),
      201,
    );
  };

  updatePaymentMethod = (req: Request, res: Response) => {
    const { id } = inputOf<{ id: number }>(res, 'params');
    send(
      res,
      this.service.updatePaymentMethod(
        getUser(req).id,
        id,
        inputOf<UpdatePaymentMethodRequest>(res, 'body'),
      ),
    );
  };

  deletePaymentMethod = (req: Request, res: Response) => {
    const { id } = inputOf<{ id: number }>(res, 'params');
    this.service.deletePaymentMethod(getUser(req).id, id);
    res.status(204).end();
  };
}
