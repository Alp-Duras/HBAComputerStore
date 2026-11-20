import { Router } from 'express';
import {
  addressIdParamsSchema,
  changeEmailSchema,
  changePasswordSchema,
  createAddressSchema,
  createPaymentMethodSchema,
  paymentMethodIdParamsSchema,
  updateAddressSchema,
  updatePaymentMethodSchema,
  updateProfileSchema,
} from '@bha/shared';
import { requireAuth } from '../../middleware/session';
import { validate } from '../../middleware/validate';
import type { AccountController } from './controller';

/** `/api/account/*`: every route requires a signed-in customer (router-level guard). */
export function accountRouter(controller: AccountController): Router {
  const router = Router();
  router.use('/account', requireAuth);
  router.get('/account', controller.get);
  router.patch('/account', validate({ body: updateProfileSchema }), controller.updateProfile);
  router.put('/account/email', validate({ body: changeEmailSchema }), controller.changeEmail);
  router.put(
    '/account/password',
    validate({ body: changePasswordSchema }),
    controller.changePassword,
  );

  router.get('/account/addresses', controller.listAddresses);
  router.post(
    '/account/addresses',
    validate({ body: createAddressSchema }),
    controller.createAddress,
  );
  router.patch(
    '/account/addresses/:addressId',
    validate({ params: addressIdParamsSchema, body: updateAddressSchema }),
    controller.updateAddress,
  );
  router.delete(
    '/account/addresses/:addressId',
    validate({ params: addressIdParamsSchema }),
    controller.deleteAddress,
  );

  router.get('/account/payment-methods', controller.listPaymentMethods);
  router.post(
    '/account/payment-methods',
    validate({ body: createPaymentMethodSchema }),
    controller.createPaymentMethod,
  );
  router.patch(
    '/account/payment-methods/:id',
    validate({ params: paymentMethodIdParamsSchema, body: updatePaymentMethodSchema }),
    controller.updatePaymentMethod,
  );
  router.delete(
    '/account/payment-methods/:id',
    validate({ params: paymentMethodIdParamsSchema }),
    controller.deletePaymentMethod,
  );
  return router;
}
