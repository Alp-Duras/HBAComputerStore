import React from 'react';

export function FrequentlyAskedQuestions(): React.JSX.Element {
  return (
    <div className="max-w-3xl mx-auto px-6 py-12 text-gray-800">
      <h1 className="text-3xl font-bold text-gray-900 mb-8 border-b pb-4">
        Online Shopping FAQ
      </h1>

      <div className="space-y-8">
        {/* Account Registration */}
        <section
          id="AccountRegistration"
          className="bg-white p-6 rounded-lg shadow-sm border border-gray-100"
        >
          <h2 className="text-xl font-semibold text-gray-900 mb-3">
            Account Registration
          </h2>
          <p className="text-gray-600 leading-relaxed">
            In order to shop online with HBA Computers Store, you must first
            register an account. Signing up for an HBA ComputerStore Online (HBA
            Computer Part - Online) account is very easy. Simply visit our
            create user account page and fill in the necessary information.
            Double-check your information before registering.
          </p>
        </section>

        {/* Stock Availability */}
        <section
          id="StockAvailability"
          className="bg-white p-6 rounded-lg shadow-sm border border-gray-100"
        >
          <h2 className="text-xl font-semibold text-gray-900 mb-3">
            Stock Availability
          </h2>
          <p className="text-gray-600 leading-relaxed">
            Our online stock reflects 3rd-party local inventory. If an item is
            out of stock, its price will not be shown. Items that are completely
            out of stock will be listed without visible pricing.
          </p>
        </section>

        {/* Online Order & Shipping */}
        <section
          id="OnlineOrderAndShipToYouFAQ"
          className="bg-white p-6 rounded-lg shadow-sm border border-gray-100 space-y-6"
        >
          <h2 className="text-xl font-semibold text-gray-900 border-b pb-2">
            Online Order & Shipping FAQ
          </h2>

          <div>
            <h3 className="font-semibold text-gray-900 mb-1">
              Q: What if one of the items I ordered online is now on back-order or unavailable?
            </h3>
            <p className="text-gray-600 leading-relaxed">
              <span className="font-medium text-gray-800">A:</span> If one or
              more items are on back-order after an online purchase has been
              processed, we will contact you to either change or void your
              order, and the item will no longer appear as available.
            </p>
          </div>
          <h3 className="font-semibold text-gray-900 mb-1">
              Q: What is our shipping costs and tax prices for our store?
            </h3>
            <p className="text-gray-600 leading-relaxed">
              <span className="font-medium text-gray-800">A:</span> 
              Our tax costs GST/HST apply respectively to the province the item is shipped to. Different for each. 
              For our shipping costs anything under $100.
              Regular shipping fee - $4.99
              Express shaipping fee - same-day or items in 2 days - $9.99
              Anything above $100 is free shipping. Most of our products are siubject to free shipping, as we are a computer parts shop and most products, PC's, graphics cards, GPUs, CPUs and hardware goes above $100.
            </p>

          <div>
            <h3 className="font-semibold text-gray-900 mb-1">
              Q: I cannot make a payment online. What are my options?
            </h3>
            <p className="text-gray-600 leading-relaxed">
              <span className="font-medium text-gray-800">A:</span> You may
              select our online credit card payment option.
            </p>
          </div>
          <div> 
            <h3 className = "font-semibold text-gray-900 mb-1">
                Q: Why are some of the payment information missing?
            </h3>
            <p className = "text-gray-600 leading-relaxed">
                <span className = "font-medium text-gray-800">A: </span> You may
                see them, as we fetched them online. Some products are sold out, so the price might not be seen for it. 
                As we do use a 3rd party API to fetch. 
            </p>
          </div>
           {/* Information in prices */}
           <h3 className = "font-semibold text-gray-900 mb-1">
                Q: What prices do we set our prices for our products in our project and why?
            </h3>
            <p className = "text-gray-600 leading-relaxed"></p>
            <span className = "font-medium text-gray-800">A: </span> Our prices are set in CAD. They are
            converted from EUR-euros to cad. Our pricing conversion covnerts prices from EUR to CAD.
        </section>
      </div>
    </div>
  );
}
